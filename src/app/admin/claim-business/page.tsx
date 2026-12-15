
"use client";

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, onSnapshot, Unsubscribe, doc, getDoc, setDoc, serverTimestamp, orderBy } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Business, ClaimRequest } from '@/lib/types';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ShieldAlert, ArrowLeft, Link2, Hourglass, CheckCircle, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export default function ClaimBusinessPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [unclaimedBusinesses, setUnclaimedBusinesses] = useState<Business[]>([]);
  const [pendingClaims, setPendingClaims] = useState<Set<string>>(new Set()); // Set of business IDs with pending claims
  const [isLoading, setIsLoading] = useState(true);
  const [isClaiming, setIsClaiming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    setIsLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists()) {
            const profile = profileDocSnap.data() as UserProfile;
            setUserProfile(profile);
            // This was the bug. It was redirecting if the role was not admin.
            // It should only redirect if the user is NOT a verified admin.
            if (profile.role !== 'admin' || !profile.verified) {
              setError("Access Denied. You must be a verified admin to claim a business.");
              router.push('/admin/dashboard'); 
            }
          } else {
            setError('User profile not found.');
            router.push('/');
          }
        } catch (err) {
            const fetchError = err instanceof Error ? err.message : 'Failed to load user profile.';
            setError(fetchError);
        }
      } else {
        router.push('/');
      }
      // This listener only sets the profile. The business/claim listener will handle the main loading state.
    });

    return () => unsubscribeAuth();
  }, [router]);


  useEffect(() => {
    if (!userProfile || error) {
      if (!userProfile) setIsLoading(false);
      return;
    }
    
    // Only proceed if the user is a verified admin
    if (userProfile.role === 'admin' && userProfile.verified) {
        let unsubBusinesses: Unsubscribe;
        let unsubClaims: Unsubscribe;

        try {
            // Find businesses that are not claimed
            const unclaimedQuery = query(collection(db, 'businesses'), where('claimed', '==', false), orderBy('name'));
            unsubBusinesses = onSnapshot(unclaimedQuery, (snapshot) => {
                setUnclaimedBusinesses(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Business)));
                setIsLoading(false);
            }, (err) => {
                setError(err.message);
                setIsLoading(false);
            });

            // Listen to all pending claims to know which businesses are already requested
            const claimsQuery = query(collection(db, 'toBeClaimed'));
            unsubClaims = onSnapshot(claimsQuery, (snapshot) => {
                const claimedIds = new Set<string>();
                snapshot.forEach(doc => {
                    claimedIds.add(doc.id); // The document ID is the business ID
                });
                setPendingClaims(claimedIds);
            });
            
            return () => {
                if (unsubBusinesses) unsubBusinesses();
                if (unsubClaims) unsubClaims();
            };
        } catch (err) {
            const setupError = err instanceof Error ? err.message : "Failed to set up data listeners.";
            setError(setupError);
            setIsLoading(false);
        }

    } else {
      // If user is not a verified admin, no need to fetch data.
      setIsLoading(false);
    }
  }, [userProfile, error]);

  const filteredBusinesses = useMemo(() => {
    if (!searchTerm) {
      return unclaimedBusinesses;
    }
    const lowercasedFilter = searchTerm.toLowerCase();
    return unclaimedBusinesses.filter(business =>
      business.name.toLowerCase().includes(lowercasedFilter) ||
      business.placeName.toLowerCase().includes(lowercasedFilter) ||
      business.description.toLowerCase().includes(lowercasedFilter)
    );
  }, [searchTerm, unclaimedBusinesses]);

  const handleRequestClaim = async (business: Business) => {
    if (!userProfile || !business.id) return;
    setIsClaiming(business.id);

    try {
        const claimRef = doc(db, 'toBeClaimed', business.id);
        const claimDoc = await getDoc(claimRef);

        if (claimDoc.exists()) {
            toast({ title: "Already Requested", description: `"${business.name}" has already been requested for claim.`, variant: "default" });
            return;
        }

        const newClaimRequest: Omit<ClaimRequest, 'timestamp'> & { timestamp: any } = {
            userId: userProfile.uid,
            userEmail: userProfile.email!,
            timestamp: serverTimestamp(),
            businessId: business.id,
            businessName: business.name,
            businessPlaceName: business.placeName,
        };

        await setDoc(claimRef, newClaimRequest);

        toast({ title: "Claim Requested", description: `Your request to claim "${business.name}" has been sent for approval.` });
    } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "An unknown error occurred.";
        toast({ title: "Request Failed", description: errorMsg, variant: "destructive" });
    } finally {
        setIsClaiming(null);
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
            <CardContent><p>{error}</p><Button onClick={() => router.push('/admin/dashboard')} className="mt-6">Back to Dashboard</Button></CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="mb-6">
            <Button variant="custom" size="sm" asChild>
                <Link href="/admin/dashboard">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Dashboard
                </Link>
            </Button>
        </div>
        <Card>
            <CardHeader>
                <CardTitle>Claim a Business</CardTitle>
                <CardDescription>Browse unclaimed businesses and request ownership. A superuser will review your claim.</CardDescription>
                <div className="relative pt-4">
                  <Search className="absolute left-3 top-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    placeholder="Search by name, location, or description..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Business</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredBusinesses.length > 0 ? filteredBusinesses.map(b => {
                            const isPending = pendingClaims.has(b.id);
                            return (
                                <TableRow key={b.id}>
                                    <TableCell className="font-medium flex items-center gap-3">
                                        <Image
                                            src={(b.imageUrls && b.imageUrls.length > 0) ? b.imageUrls[0] : 'https://placehold.co/100x100.png'}
                                            alt={b.name}
                                            width={48}
                                            height={48}
                                            className="rounded-md object-cover"
                                        />
                                        {b.name}
                                    </TableCell>
                                    <TableCell>{b.placeName}</TableCell>
                                    <TableCell className="max-w-xs truncate text-muted-foreground">{b.description}</TableCell>
                                    <TableCell className="text-right">
                                        {isPending ? (
                                            <Button size="sm" variant="custom" disabled>
                                                <Hourglass className="mr-2 h-4 w-4" />
                                                Pending Approval
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                onClick={() => handleRequestClaim(b)}
                                                disabled={isClaiming === b.id}
                                            >
                                                {isClaiming === b.id ? (
                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                ) : (
                                                    <Link2 className="mr-2 h-4 w-4" />
                                                )}
                                                Request to Claim
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            );
                        }) : <TableRow><TableCell colSpan={4} className="text-center h-24">No businesses found matching your search.</TableCell></TableRow>}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      </main>
    </div>
  );
}
