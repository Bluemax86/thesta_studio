
"use client";

import { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot, Unsubscribe, doc, getDoc, writeBatch, deleteDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ref as storageRef, deleteObject } from "firebase/storage";
import { auth, db, storage } from '@/lib/firebase';
import type { UserProfile, Business } from '@/lib/types';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Edit, Loader2, ShieldAlert, Link2, ArrowLeft, Trash2 } from 'lucide-react';
import { ClaimBusinessDialog } from '@/components/superuser/ClaimBusinessDialog';
import { DeleteBusinessDialog } from '@/components/superuser/DeleteBusinessDialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export default function BusinessesByTypePage() {
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();

  const businessTypeSlug = params.type as string;
  const decodedSlug = useMemo(() => decodeURIComponent(businessTypeSlug), [businessTypeSlug]);
  const businessType = useMemo(() => decodedSlug.replace(/-/g, ' '), [decodedSlug]);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isClaimDialogOpen, setIsClaimDialogOpen] = useState(false);
  const [businessToClaim, setBusinessToClaim] = useState<Business | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [businessToDelete, setBusinessToDelete] = useState<Business | null>(null);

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
              const businessesQuery = query(collection(db, 'businesses'), where('type', 'array-contains', businessType.toLowerCase()));
              const unsubBusinesses = onSnapshot(businessesQuery, (snap) => setBusinesses(snap.docs.map(d => ({ id: d.id, ...d.data() } as Business))), (err) => setError(err.message));
              unsubscribers.push(unsubBusinesses);
              
              const adminsQuery = query(collection(db, 'profiles'), where('role', '==', 'admin'));
              const unsubAdmins = onSnapshot(adminsQuery, (snap) => setAdminUsers(snap.docs.map(d => d.data() as UserProfile)), (err) => setError(err.message));
              unsubscribers.push(unsubAdmins);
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
  }, [router, businessType]);
  
  const handleOpenClaimDialog = (business: Business) => {
    setBusinessToClaim(business);
    setIsClaimDialogOpen(true);
  };
  
  const handleOpenDeleteDialog = (business: Business) => {
    setBusinessToDelete(business);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmClaim = async (businessId: string, adminUid: string) => {
    try {
        await updateDoc(doc(db, 'businesses', businessId), { ownerId: adminUid, claimed: true });
        toast({ title: "Business Claimed!", description: "The business has been assigned to the admin." });
    } catch(err) {
        toast({ title: "Claim Failed", description: (err as Error).message, variant: "destructive" });
    } finally {
        setIsClaimDialogOpen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!businessToDelete) return;
    try {
      if (businessToDelete.imageUrls) {
        for (const url of businessToDelete.imageUrls) {
          if (url.includes("firebasestorage.googleapis.com")) {
            try { await deleteObject(storageRef(storage, url)); } catch (e) { console.warn(e); }
          }
        }
      }
      await deleteDoc(doc(db, "businesses", businessToDelete.id));
      toast({ title: "Business Deleted" });
    } catch (err) {
      toast({ title: "Deletion Failed", description: (err as Error).message, variant: "destructive" });
    } finally {
      setIsDeleteDialogOpen(false);
    }
  };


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
    <>
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        
        <div className="mb-6">
            <Button variant="outline" size="sm" asChild>
                <Link href="/superuser/dashboard">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Dashboard
                </Link>
            </Button>
        </div>

        <Card>
            <CardHeader>
                <CardTitle className="capitalize">Businesses: {businessType}</CardTitle>
                <CardDescription>A list of all businesses classified as '{businessType}'.</CardDescription>
            </CardHeader>
            <CardContent>
                <TooltipProvider>
                <Table>
                    <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Location</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {businesses.length > 0 ? businesses.map(b => (
                            <TableRow key={b.id}>
                                <TableCell className="font-medium">{b.name}</TableCell>
                                <TableCell>{b.placeName}</TableCell>
                                <TableCell>{b.claimed ? "Claimed" : "Unclaimed"}</TableCell>
                                <TableCell className="text-right space-x-1">
                                    <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" asChild><Link href={`/admin/manage-business/${b.id}`}><Edit className="h-4 w-4"/></Link></Button></TooltipTrigger><TooltipContent><p>Edit</p></TooltipContent></Tooltip>
                                    {!b.claimed && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" onClick={() => handleOpenClaimDialog(b)}><Link2 className="h-4 w-4"/></Button></TooltipTrigger><TooltipContent><p>Claim</p></TooltipContent></Tooltip>}
                                    <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleOpenDeleteDialog(b)}><Trash2 className="h-4 w-4"/></Button></TooltipTrigger><TooltipContent><p>Delete</p></TooltipContent></Tooltip>
                                </TableCell>
                            </TableRow>
                        )) : <TableRow><TableCell colSpan={4} className="text-center h-24">No businesses found for this type.</TableCell></TableRow>}
                    </TableBody>
                </Table>
            </TooltipProvider>
            </CardContent>
        </Card>
      </main>
    </div>
    {businessToClaim && (
      <ClaimBusinessDialog isOpen={isClaimDialogOpen} onOpenChange={setIsClaimDialogOpen} onConfirmClaim={handleConfirmClaim} business={businessToClaim} adminUsers={adminUsers} />
    )}
    {businessToDelete && (
      <DeleteBusinessDialog isOpen={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen} businessName={businessToDelete.name} onConfirmDelete={handleConfirmDelete} />
    )}
    </>
  );
}
