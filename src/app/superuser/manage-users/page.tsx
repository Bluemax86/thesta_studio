
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot, type Unsubscribe, doc, getDoc, writeBatch, Timestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import { format } from 'date-fns';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ShieldAlert, UserCheck, ArrowLeft, ShieldCheckIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export default function ManageUsersPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [pendingAdmins, setPendingAdmins] = useState<UserProfile[]>([]);
  const [verifiedAdmins, setVerifiedAdmins] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let unsubscribers: Unsubscribe[] = [];
    setIsLoading(true);

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      unsubscribers.forEach(unsub => unsub());
      unsubscribers = [];

      if (user) {
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (!isMounted) return;

          if (profileDocSnap.exists()) {
            const profileData = profileDocSnap.data() as UserProfile;
            setUserProfile(profileData);

            if (profileData.role === 'superuser') {
              const pendingAdminsQuery = query(collection(db, 'profiles'), where('role', '==', 'admin'), where('verified', '==', false));
              const unsubPending = onSnapshot(pendingAdminsQuery, (snap) => setPendingAdmins(snap.docs.map(d => d.data() as UserProfile)), (err) => setError(err.message));

              const verifiedAdminsQuery = query(collection(db, 'profiles'), where('role', '==', 'admin'), where('verified', '==', true));
              const unsubVerified = onSnapshot(verifiedAdminsQuery, (snap) => setVerifiedAdmins(snap.docs.map(d => d.data() as UserProfile)), (err) => setError(err.message));

              unsubscribers = [unsubPending, unsubVerified];
            } else {
              setError('Access Denied.');
              router.push('/');
            }
          } else {
            setError('User profile not found.');
            router.push('/');
          }
        } catch (err) {
          if (isMounted) setError(err instanceof Error ? err.message : 'Failed to load data.');
        } finally {
          if (isMounted) setIsLoading(false);
        }
      } else {
        router.push('/');
        if (isMounted) setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeAuth();
      unsubscribers.forEach(unsub => unsub());
    };
  }, [router]);

  const handleVerifyAdmin = async (adminUid: string) => {
    setIsVerifying(adminUid);
    try {
      const adminProfileRef = doc(db, 'profiles', adminUid);
      await writeBatch(db).update(adminProfileRef, { verified: true }).commit();
      toast({ title: "Admin Verified!", description: "The user now has full admin privileges." });
    } catch (err) {
      toast({ title: "Verification Failed", description: (err as Error).message, variant: "destructive" });
    } finally {
      setIsVerifying(null);
    }
  };
  
  const formatDate = (timestamp: Timestamp | undefined) => {
    if (!timestamp) return 'N/A';
    return format(timestamp.toDate(), 'PPP');
  }

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
          <Card className="max-w-md mx-auto shadow-lg">
            <CardHeader><CardTitle className="text-destructive flex items-center justify-center"><ShieldAlert className="h-8 w-8 mr-2" /> Error</CardTitle></CardHeader>
            <CardContent><p>{error}</p><Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button></CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8 space-y-8">
        <div className="mb-6">
          <Button variant="custom" size="sm" asChild>
            <Link href="/superuser/dashboard">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Link>
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Pending Admin Verifications</CardTitle>
            <CardDescription>These users have signed up as business owners and are awaiting approval.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Signed Up</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
              <TableBody>
                {pendingAdmins.length > 0 ? pendingAdmins.map(admin => (
                  <TableRow key={admin.uid}>
                    <TableCell className="font-medium">{admin.fullName}</TableCell>
                    <TableCell>{admin.email}</TableCell>
                    <TableCell>{formatDate(admin.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" onClick={() => handleVerifyAdmin(admin.uid)} disabled={isVerifying === admin.uid}>
                        {isVerifying === admin.uid ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
                        <span className="ml-2 hidden sm:inline">{isVerifying === admin.uid ? 'Verifying...' : 'Verify'}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                )) : <TableRow><TableCell colSpan={4} className="text-center h-24">No pending verifications.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Verified Admin Users</CardTitle>
            <CardDescription>These users have been approved as business owners.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
              <TableBody>
                {verifiedAdmins.length > 0 ? verifiedAdmins.map(admin => (
                  <TableRow key={admin.uid}>
                    <TableCell className="font-medium">{admin.fullName}</TableCell>
                    <TableCell>{admin.email}</TableCell>
                    <TableCell>
                        <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                           <ShieldCheckIcon className="mr-1 h-3 w-3"/> Verified
                        </Badge>
                    </TableCell>
                  </TableRow>
                )) : <TableRow><TableCell colSpan={3} className="text-center h-24">No verified admin users found.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
