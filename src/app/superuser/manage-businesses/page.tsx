
"use client";

import { useEffect, useState, useMemo, Suspense, FormEvent } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, onSnapshot, type Unsubscribe, doc, getDoc, writeBatch, deleteDoc, updateDoc, orderBy, where } from 'firebase/firestore';
import { auth, db, storage } from '@/lib/firebase';
import type { UserProfile, ClaimRequest, Business, Place } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';
import { ref as storageRef, deleteObject } from "firebase/storage";

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ShieldAlert, ArrowLeft, PlusCircle, Check, X, ShieldQuestion, Edit, Link2, Trash2, Search } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ClaimBusinessDialog } from '@/components/superuser/ClaimBusinessDialog';
import { DeleteBusinessDialog } from '@/components/superuser/DeleteBusinessDialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';


function ManageBusinessesComponent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [claimRequests, setClaimRequests] = useState<ClaimRequest[]>([]);
  const [allBusinesses, setAllBusinesses] = useState<Business[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState<string | null>(null); // holds businessId being processed
  const [error, setError] = useState<string | null>(null);

  const [isClaimDialogOpen, setIsClaimDialogOpen] = useState(false);
  const [businessToClaim, setBusinessToClaim] = useState<Business | null>(null);
  const [associatedClaimRequest, setAssociatedClaimRequest] = useState<ClaimRequest | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [businessToDelete, setBusinessToDelete] = useState<Business | null>(null);
  
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || "");
  const [selectedPlace, setSelectedPlace] = useState(searchParams.get('place') || "all");


  useEffect(() => {
    let isMounted = true;
    let unsubscribers: Unsubscribe[] = [];

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      unsubscribers.forEach(unsub => unsub());
      unsubscribers = [];

      if (user) {
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (!isMounted) return;

          if (profileDocSnap.exists()) {
            const profile = profileDocSnap.data() as UserProfile;
            setUserProfile(profile);

            if (profile.role === 'superuser') {
              // Listener for claim requests
              const claimsQuery = query(collection(db, 'toBeClaimed'), orderBy('timestamp', 'desc'));
              const unsubClaims = onSnapshot(claimsQuery, (snapshot) => {
                  setClaimRequests(snapshot.docs.map(d => ({...d.data(), businessId: d.id } as ClaimRequest)));
              }, (err) => { setError(err.message); console.error("Error fetching claims:", err) });
              unsubscribers.push(unsubClaims);

              // Listener for all businesses, ordered by name
              const businessesQuery = query(collection(db, 'businesses'), orderBy('name'));
              const unsubBusinesses = onSnapshot(businessesQuery, (snapshot) => {
                  setAllBusinesses(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Business)));
              }, (err) => { setError(err.message); console.error("Error fetching businesses:", err) });
              unsubscribers.push(unsubBusinesses);
              
              // Listener for admin users
              const adminsQuery = query(collection(db, 'profiles'), where('role', '==', 'admin'), where('verified', '==', true));
              const unsubAdmins = onSnapshot(adminsQuery, (snap) => setAdminUsers(snap.docs.map(d => d.data() as UserProfile)), (err) => setError(err.message));
              unsubscribers.push(unsubAdmins);
              
              // Listener for places
              const placesQuery = query(collection(db, "places"), orderBy("place"));
              const unsubPlaces = onSnapshot(placesQuery, (snapshot) => {
                setPlaces(snapshot.docs.map(d => d.data() as Place));
              }, (err) => { setError(err.message); console.error("Error fetching places:", err); });
              unsubscribers.push(unsubPlaces);
            } else {
              setError('Access Denied.');
              router.push('/');
            }
          } else {
            setError('User profile not found.');
            router.push('/');
          }
        } catch (err) {
          if (isMounted) {
            const fetchError = err instanceof Error ? err.message : 'Failed to load data.';
            setError(fetchError);
          }
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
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
  
  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    updateUrlParams();
  };

  const clearSearch = () => {
    setSearchTerm('');
    // Also update URL immediately when clearing
    const params = new URLSearchParams(searchParams);
    params.delete('search');
    router.push(`${pathname}?${params.toString()}`);
  }

  const updateUrlParams = () => {
    const params = new URLSearchParams(searchParams);
    if (searchTerm) {
        params.set('search', searchTerm);
    } else {
        params.delete('search');
    }
    if (selectedPlace !== 'all') {
        params.set('place', selectedPlace);
    } else {
        params.delete('place');
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  const unclaimedBusinesses = useMemo(() => {
    const businessesWithPendingClaims = new Set(claimRequests.map(cr => cr.businessId));
    return allBusinesses.filter(b => !b.claimed && !businessesWithPendingClaims.has(b.id));
  }, [allBusinesses, claimRequests]);

  const filteredUnclaimedBusinesses = useMemo(() => {
    let businessesToFilter = unclaimedBusinesses;
    const urlSearchTerm = searchParams.get('search') || '';
    const urlPlace = searchParams.get('place') || 'all';

    if (urlPlace !== "all") {
        businessesToFilter = businessesToFilter.filter(business => business.placeName === urlPlace);
    }
    
    if (!urlSearchTerm) {
        return businessesToFilter;
    }

    const lowercasedFilter = urlSearchTerm.toLowerCase();
    return businessesToFilter.filter(business =>
        business.name.toLowerCase().includes(lowercasedFilter)
    );
  }, [searchParams, unclaimedBusinesses]);

  const processClaim = async (claim: ClaimRequest, approve: boolean) => {
    setIsProcessing(claim.businessId);
    try {
      const batch = writeBatch(db);
      const claimRef = doc(db, 'toBeClaimed', claim.businessId);
      
      if (approve) {
        const businessRef = doc(db, 'businesses', claim.businessId);
        batch.update(businessRef, {
          ownerId: claim.userId,
          claimed: true
        });
      }
      
      batch.delete(claimRef);
      
      await batch.commit();

      toast({
        title: approve ? "Claim Approved" : "Claim Rejected",
        description: `The request for "${claim.businessName}" has been ${approve ? 'approved' : 'rejected'}.`,
      });

    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "An unknown error occurred.";
      toast({ title: "Action Failed", description: errorMsg, variant: "destructive" });
    } finally {
      setIsProcessing(null);
    }
  };
  
  const handleOpenClaimDialog = (business: Business) => {
    const claim = claimRequests.find(cr => cr.businessId === business.id) || null;
    setAssociatedClaimRequest(claim);
    setBusinessToClaim(business);
    setIsClaimDialogOpen(true);
  };
  
  const handleOpenDeleteDialog = (business: Business) => {
    setBusinessToDelete(business);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmClaim = async (businessId: string, adminUid: string) => {
    try {
        const batch = writeBatch(db);
        
        // Update the business owner
        const businessRef = doc(db, 'businesses', businessId);
        batch.update(businessRef, { ownerId: adminUid, claimed: true });

        // If a claim request exists for this business, delete it
        const claimRef = doc(db, 'toBeClaimed', businessId);
        const claimDoc = await getDoc(claimRef);
        if (claimDoc.exists()) {
            batch.delete(claimRef);
        }

        await batch.commit();

        toast({ title: "Business Assigned!", description: "The business has been assigned to the admin." });
    } catch(err) {
        toast({ title: "Assignment Failed", description: (err as Error).message, variant: "destructive" });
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
          <p className="ml-4 text-lg">Loading Management Area...</p>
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
            <CardHeader><CardTitle className="flex items-center justify-center text-destructive"><ShieldAlert className="h-8 w-8 mr-2" /> Error</CardTitle></CardHeader>
            <CardContent><p>{error}</p><Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button></CardContent>
          </Card>
        </div>
      </div>
    );
  }
  
  if (!userProfile || userProfile.role !== 'superuser') {
    return null;
  }

  return (
    <>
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

        <section>
            <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
                <div>
                  <h2 className="text-3xl font-bold flex items-center"><ShieldQuestion className="mr-3 h-8 w-8 text-primary"/>Business Claim Requests</h2>
                  <p className="text-muted-foreground">Review and approve or reject requests from business owners.</p>
                </div>
            </div>
            <Card>
                <CardContent className="p-0">
                    <TooltipProvider>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Business Name</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead>Requested By</TableHead>
                                <TableHead>Requested</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {claimRequests.length > 0 ? claimRequests.map(claim => (
                                <TableRow key={claim.businessId}>
                                    <TableCell className="font-medium">{claim.businessName}</TableCell>
                                    <TableCell>{claim.businessPlaceName}</TableCell>
                                    <TableCell>{claim.userEmail}</TableCell>
                                    <TableCell>
                                      {claim.timestamp && 'toDate' in claim.timestamp 
                                          ? formatDistanceToNow(claim.timestamp.toDate(), { addSuffix: true }) 
                                          : 'Just now'}
                                    </TableCell>
                                    <TableCell className="text-right space-x-1">
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    onClick={() => processClaim(claim, true)}
                                                    disabled={isProcessing === claim.businessId}
                                                    className="text-green-600 hover:text-green-700"
                                                >
                                                    {isProcessing === claim.businessId ? <Loader2 className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4"/>}
                                                </Button>
                                            </TooltipTrigger>
                                            <TooltipContent><p>Approve Claim</p></TooltipContent>
                                        </Tooltip>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon" 
                                                    onClick={() => processClaim(claim, false)}
                                                    disabled={isProcessing === claim.businessId}
                                                    className="text-destructive hover:text-destructive"
                                                >
                                                    {isProcessing === claim.businessId ? <Loader2 className="h-4 w-4 animate-spin"/> : <X className="h-4 w-4"/>}
                                                </Button>
                                            </TooltipTrigger>
                                            <TooltipContent><p>Reject Claim</p></TooltipContent>
                                        </Tooltip>
                                    </TableCell>
                                </TableRow>
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                                        No pending claim requests.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    </TooltipProvider>
                </CardContent>
            </Card>
        </section>

        <section>
            <div className="flex items-center justify-between mb-2 gap-4 flex-wrap">
                <div>
                  <h2 className="text-3xl font-bold">All Unclaimed Businesses</h2>
                  <p className="text-muted-foreground">Manage or manually assign businesses that have no owner.</p>
                </div>
                 <Button asChild size="lg" variant="custom">
                  <Link href="/admin/add-business?claimed=false">
                    <PlusCircle className="mr-2 h-5 w-5" /> Add Unclaimed Business
                  </Link>
                </Button>
            </div>
            <form onSubmit={handleSearch}>
              <div className="my-4 flex flex-col sm:flex-row items-end gap-4">
                  <div className="w-full sm:w-auto flex-grow">
                      <Label htmlFor="place-filter">Filter by Place</Label>
                      <Select value={selectedPlace} onValueChange={setSelectedPlace}>
                          <SelectTrigger id="place-filter" className="w-full">
                              <SelectValue placeholder="Filter by place" />
                          </SelectTrigger>
                          <SelectContent>
                              <SelectItem value="all">All Places</SelectItem>
                              {places.map(p => (
                                  <SelectItem key={p.id} value={p.place}>{p.place}</SelectItem>
                              ))}
                          </SelectContent>
                      </Select>
                  </div>
                  <div className="w-full sm:w-auto flex-grow">
                    <Label htmlFor="name-search">Search by Name</Label>
                    <div className="relative">
                      <Input
                          id="name-search"
                          placeholder="Search unclaimed businesses..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pr-8"
                      />
                      {searchTerm && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground"
                          onClick={clearSearch}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <Button type="submit">
                      <Search className="mr-2 h-4 w-4" /> Search
                  </Button>
              </div>
            </form>
            <Card>
                <CardContent className="p-0">
                  <div className="relative w-full overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[80px]">Image</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredUnclaimedBusinesses.length > 0 ? filteredUnclaimedBusinesses.map(b => {
                                const currentParams = new URLSearchParams(searchParams.toString());
                                return (
                                <TableRow key={b.id}>
                                     <TableCell>
                                        <Image 
                                            src={(b.imageUrls && b.imageUrls.length > 0 && b.imageUrls[0].startsWith('http')) ? b.imageUrls[0] : "https://placehold.co/100x100.png"}
                                            alt={b.name}
                                            width={64}
                                            height={64}
                                            className="rounded-md object-cover"
                                            unoptimized={true}
                                        />
                                    </TableCell>
                                    <TableCell className="font-medium">{b.name}</TableCell>
                                    <TableCell>{b.placeName}</TableCell>
                                    <TableCell className="capitalize">{b.type.join(', ')}</TableCell>
                                    <TableCell className="text-right space-x-1">
                                      <TooltipProvider>
                                      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" asChild><Link href={`/admin/manage-business/${b.id}?${currentParams.toString()}`}><Edit className="h-4 w-4"/></Link></Button></TooltipTrigger><TooltipContent><p>Edit</p></TooltipContent></Tooltip>
                                      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" onClick={() => handleOpenClaimDialog(b)}><Link2 className="h-4 w-4"/></Button></TooltipTrigger><TooltipContent><p>Assign to Admin</p></TooltipContent></Tooltip>
                                      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => handleOpenDeleteDialog(b)}><Trash2 className="h-4 w-4"/></Button></TooltipTrigger><TooltipContent><p>Delete</p></TooltipContent></Tooltip>
                                      </TooltipProvider>
                                    </TableCell>
                                </TableRow>
                                );
                            }) : <TableRow><TableCell colSpan={5} className="text-center h-24 text-muted-foreground">{searchTerm ? 'No matching unclaimed businesses found.' : 'No other unclaimed businesses found.'}</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                  </div>
                </CardContent>
            </Card>
        </section>
      </main>
    </div>
    {businessToClaim && (
      <ClaimBusinessDialog isOpen={isClaimDialogOpen} onOpenChange={setIsClaimDialogOpen} onConfirmClaim={handleConfirmClaim} business={businessToClaim} adminUsers={adminUsers} claimRequest={associatedClaimRequest} />
    )}
    {businessToDelete && (
      <DeleteBusinessDialog isOpen={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen} businessName={businessToDelete.name} onConfirmDelete={handleConfirmDelete} />
    )}
    </>
  );
}

export default function ManageBusinessesPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <ManageBusinessesComponent />
        </Suspense>
    )
}

    