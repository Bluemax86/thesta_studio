
"use client";

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, collection, getDocs, query, orderBy, deleteDoc, writeBatch, where, onSnapshot, Unsubscribe, limit } from 'firebase/firestore';
import Image from 'next/image';
import Link from 'next/link';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Accommodation, AccommodationType, Resort } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PlusCircle, MoreVertical, Trash2, Edit, Loader2, ShieldAlert, ArrowLeft } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader as ShadTableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from '@/hooks/use-toast';
import { mapStoredAmenities } from '@/lib/amenity-icons';
import { AddAccommodationDialog } from '@/components/admin/AddAccommodationDialog';
import { DeleteAccommodationDialog } from '@/components/admin/DeleteAccommodationDialog';


export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [resortDetails, setResortDetails] = useState<Resort | null>(null);
  const [accommodations, setAccommodations] = useState<Accommodation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [accommodationToDelete, setAccommodationToDelete] = useState<Accommodation | null>(null);


  useEffect(() => {
    setIsLoading(true);
    console.log("[AdminDashboard] Auth effect: Subscribing to onAuthStateChanged.");
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        console.log(`[AdminDashboard] Auth effect: User found (UID: ${user.uid}). Setting currentUser.`);
        setCurrentUser(user);
      } else {
        console.log("[AdminDashboard] Auth effect: No user found. Redirecting to /.");
        setCurrentUser(null);
        setUserProfile(null);
        setResortDetails(null);
        setIsLoading(false);
        router.push('/');
      }
    });
    return () => {
      console.log("[AdminDashboard] Auth effect: Unsubscribing from onAuthStateChanged.");
      unsubscribe();
    }
  }, [router]);

  useEffect(() => {
    if (!currentUser) {
      if (isLoading && !auth.currentUser) {
        console.log("[AdminDashboard] Profile effect: No currentUser, auth.currentUser also null, isLoading was true. Setting isLoading to false.");
        setIsLoading(false);
      }
      return;
    }
    
    console.log(`[AdminDashboard] Profile effect: currentUser detected (UID: ${currentUser.uid}). Fetching profile and initial data listener setup.`);
        
    let unsubscribeAccommodations: Unsubscribe | undefined;

    const fetchProfileAndData = async () => {
      if (!isLoading) setIsLoading(true); 

      try {
        console.log(`[AdminDashboard] Profile effect: Fetching profile for UID: ${currentUser.uid}`);
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);

        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);
          console.log(`[AdminDashboard] Profile effect: Profile found for UID ${currentUser.uid}, Role: ${profileData.role}`);

          if (profileData.role === 'admin') {
            setError(null);
            
            console.log(`[AdminDashboard] Fetching resort details for admin UID: ${currentUser.uid}`);
            const resortsRef = collection(db, 'resorts');
            const resortQuery = query(resortsRef, where('ownerId', '==', currentUser.uid), limit(1));
            const resortQuerySnapshot = await getDocs(resortQuery);

            if (!resortQuerySnapshot.empty) {
                const resortDocSnap = resortQuerySnapshot.docs[0];
                setResortDetails({ id: resortDocSnap.id, ...resortDocSnap.data() } as Resort);
                console.log(`[AdminDashboard] Resort details found with ID: ${resortDocSnap.id}`);
            } else {
                setResortDetails(null);
                console.log(`[AdminDashboard] No resort details found for this admin (ownerId: ${currentUser.uid}).`);
            }

            setIsDataLoading(true); 
            console.log(`[AdminDashboard] Profile effect: User is admin. Setting up accommodations listener for adminUid: ${currentUser.uid}`);
            
            const accommodationsColRef = collection(db, 'accommodations');
            const q = query(accommodationsColRef, where('ownerId', '==', currentUser.uid), orderBy('name'));
            
            unsubscribeAccommodations = onSnapshot(q, (querySnapshot) => {
              console.log(`[AdminDashboard] Accommodations snapshot received: ${querySnapshot.docs.length} accommodations for adminUid: ${currentUser.uid}`);
              const fetchedAccommodations = querySnapshot.docs.map(docSnap => {
                const data = docSnap.data();
                const storedAmenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
                  ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
                  : [];
                return {
                  id: docSnap.id,
                  ownerId: data.ownerId,
                  name: data.name,
                  type: data.type as AccommodationType,
                  location: data.location,
                  pricePerNight: data.pricePerNight,
                  bedrooms: data.bedrooms ?? 0,
                  rating: data.rating,
                  reviewsCount: data.reviewsCount,
                  maxGuests: data.maxGuests,
                  title: data.title, // Keep for now if type has it, ensure it's handled
                  description: data.description,
                  thumbnailImage: data.thumbnailImage || 'https://placehold.co/80x60.png?text=No+Image&data-ai-hint=thumbnail',
                  images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?text=No+Image&data-ai-hint=placeholder view'],
                  amenities: mapStoredAmenities(storedAmenitiesFromDb),
                } as Accommodation;
              });
              setAccommodations(fetchedAccommodations);
              setIsDataLoading(false); 
              setError(null); 
            }, (err) => {
              console.error('[AdminDashboard] Error fetching accommodations with onSnapshot:', err);
              const fetchErrorMsg = err instanceof Error ? err.message : 'Failed to load accommodations.';
              setError(fetchErrorMsg);
              toast({ title: "Error Loading Listings", description: fetchErrorMsg, variant: "destructive" });
              setIsDataLoading(false);
            });

          } else {
            setError('Access Denied. You do not have admin privileges.');
            console.log(`[AdminDashboard] Profile effect: User UID ${currentUser.uid} is not admin. Role: ${profileData.role}. Redirecting.`);
            setResortDetails(null);
            router.push('/');
          }
        } else {
          setError('User profile not found.');
          setResortDetails(null);
          console.warn(`[AdminDashboard] Profile effect: User profile not found for UID ${currentUser.uid}. Redirecting.`);
          router.push('/');
        }
      } catch (err) {
        console.error('[AdminDashboard] Profile effect: Error fetching dashboard data:', err);
        const dashboardErrorMsg = err instanceof Error ? err.message : 'Failed to load dashboard data.';
        setError(dashboardErrorMsg);
        setResortDetails(null);
        toast({ title: "Error", description: dashboardErrorMsg, variant: "destructive" });
      } finally {
        console.log("[AdminDashboard] Profile effect: fetchProfileAndData finished. Setting isLoading to false.");
        setIsLoading(false);
      }
    };

    fetchProfileAndData();

    return () => {
      if (unsubscribeAccommodations) {
        console.log("[AdminDashboard] Profile effect: Unsubscribing from accommodations listener.");
        unsubscribeAccommodations();
      }
    };
  }, [currentUser, router, toast]); 


  const handleAddAccommodationClick = () => {
    setIsAddDialogOpen(true);
  };

  const handleAccommodationAdded = () => {
    setIsAddDialogOpen(false);
    // Accommodations list will auto-update due to onSnapshot
  };

  const openDeleteDialog = (accommodation: Accommodation) => {
    setAccommodationToDelete(accommodation);
    setIsDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!accommodationToDelete || !currentUser?.uid) return;
    if (accommodationToDelete.ownerId !== currentUser.uid) {
        toast({ title: "Unauthorized", description: "You can only delete accommodations you own.", variant: "destructive" });
        return;
    }

    try {
      const availabilityQuery = query(
        collection(db, "availability"),
        where("accommodationId", "==", accommodationToDelete.id),
        where("ownerId", "==", currentUser.uid) 
      );
      const availabilitySnapshot = await getDocs(availabilityQuery);
      const batch = writeBatch(db);
      availabilitySnapshot.forEach(doc => {
        batch.delete(doc.ref);
      });
      await batch.commit();
      console.log(`[AdminDashboard] Deleted ${availabilitySnapshot.size} availability documents for accommodation ${accommodationToDelete.id}`);

      await deleteDoc(doc(db, 'accommodations', accommodationToDelete.id));
      
      toast({ title: "Accommodation Deleted", description: `${accommodationToDelete.name} has been successfully deleted.` });
      setAccommodationToDelete(null);
      setIsDeleteDialogOpen(false);
    } catch (error) {
      console.error('[AdminDashboard] Error deleting accommodation:', error);
      const deleteErrorMsg = error instanceof Error ? error.message : 'Failed to delete accommodation.';
      toast({ title: "Deletion Error", description: deleteErrorMsg, variant: "destructive" });
    }
  };


  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading Admin Dashboard...</p>
        </div>
      </div>
    );
  }

  if (error && (!userProfile || userProfile.role !== 'admin')) {
     return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
          <Card className="max-w-md mx-auto shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center justify-center text-destructive">
                <ShieldAlert className="h-8 w-8 mr-2" /> 
                {error.includes('Access Denied') || error.includes('profile not found') ? 'Access Denied' : 'Error'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p>{error}</p>
              <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!userProfile || userProfile.role !== 'admin') {
    return (
         <div className="flex flex-col min-h-screen">
            <AppHeader />
            <div className="flex-grow container mx-auto px-4 py-8 text-center">
              <Card className="max-w-md mx-auto shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center justify-center text-destructive">
                    <ShieldAlert className="h-8 w-8 mr-2" /> Access Denied
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p>You do not have permission to view this page. Ensure you are logged in with an admin account.</p>
                  <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
                </CardContent>
              </Card>
            </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      
      {/* Full-width Banner Area */}
      <div className="relative w-full h-64 md:h-80 shadow-lg group mb-8">
        <Image
          src={resortDetails?.bannerImageUrl || "https://placehold.co/1200x400.png"}
          alt={resortDetails?.name || "Resort banner placeholder"}
          fill
          style={{ objectFit: 'cover' }}
          data-ai-hint="resort landscape aerial"
          priority
          unoptimized={!!resortDetails?.bannerImageUrl?.includes('firebasestorage.googleapis.com')}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" /> 
        {resortDetails && (
          <div className="absolute bottom-0 left-0 right-0 p-4 md:p-6 text-white flex items-end gap-4 container mx-auto"> {/* Container for content within banner */}
            {resortDetails.logoUrl && (
              <div className="relative w-16 h-16 md:w-24 md:h-24 rounded-md overflow-hidden flex-shrink-0 bg-white border-2 border-white/50 shadow-lg">
                <Image
                  src={resortDetails.logoUrl}
                  alt={`${resortDetails.name} logo`}
                  fill
                  style={{ objectFit: 'contain' }}
                  unoptimized={!!resortDetails.logoUrl.includes('firebasestorage.googleapis.com')}
                />
              </div>
            )}
            <div className="flex-grow">
              <h1 className="text-2xl md:text-4xl font-bold drop-shadow-md">{resortDetails.name}</h1>
              {resortDetails.tagline && (
                <p className="text-sm md:text-base text-gray-200 drop-shadow-sm">{resortDetails.tagline}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main content area, constrained width */}
      <main className="flex-grow container mx-auto px-4 pb-8"> {/* Added pb-8 for bottom padding */}
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-2xl">Accommodations Dashboard</CardTitle>
              <CardDescription>Manage your resort's accommodations.</CardDescription>
            </div>
            <Button onClick={handleAddAccommodationClick} size="lg">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Accommodation
            </Button>
          </CardHeader>
          <CardContent>
            {isDataLoading && accommodations.length === 0 && ( 
                 <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="ml-3 text-muted-foreground">Loading accommodations...</p>
                </div>
            )}
            {error && !isDataLoading && (
              <div className="mb-4 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-md">
                <p className="font-semibold">Could not load accommodations:</p>
                <p>{error}</p>
              </div>
            )}
            {!isDataLoading && accommodations.length === 0 && !error && (
              <p className="text-muted-foreground text-center py-8">No accommodations found for your account. Click "Add New Accommodation" to get started.</p>
            )}
            {accommodations.length > 0 && ( 
              <div className="overflow-x-auto">
                <Table>
                  <ShadTableHeader>
                    <TableRow>
                      <TableHead className="w-[80px]">Image</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Bedrooms</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead className="text-right">Price/Night</TableHead>
                      <TableHead className="text-center w-[100px]">Actions</TableHead>
                    </TableRow>
                  </ShadTableHeader>
                  <TableBody>
                    {accommodations.map((acc) => {
                      const imgSrc = acc.thumbnailImage || "https://placehold.co/80x60.png?text=No+Image&data-ai-hint=thumbnail";
                      const isFirebaseStorageUrl = imgSrc.includes('firebasestorage.googleapis.com');

                      return (
                        <TableRow key={acc.id}>
                          <TableCell>
                            <div className="w-16 h-12 relative rounded overflow-hidden">
                              <Image
                                src={imgSrc}
                                alt={acc.name}
                                fill
                                style={{ objectFit: "cover" }}
                                unoptimized={isFirebaseStorageUrl}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">{acc.name}</TableCell>
                          <TableCell>{acc.type}</TableCell>
                          <TableCell>{acc.bedrooms}</TableCell>
                          <TableCell>{acc.location}</TableCell>
                          <TableCell className="text-right text-primary font-semibold">${acc.pricePerNight}</TableCell>
                          <TableCell className="text-center">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={`Actions for ${acc.name}`}>
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/admin/manage-accommodation/${acc.id}`} className="flex items-center cursor-pointer">
                                    <Edit className="mr-2 h-4 w-4" /> Manage
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => openDeleteDialog(acc)}
                                  className="text-destructive focus:text-destructive focus:bg-destructive/10 flex items-center cursor-pointer"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
      <AddAccommodationDialog
        isOpen={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onAccommodationAdded={handleAccommodationAdded}
      />
      {accommodationToDelete && (
        <DeleteAccommodationDialog
            isOpen={isDeleteDialogOpen}
            onOpenChange={setIsDeleteDialogOpen}
            accommodationName={accommodationToDelete.name}
            onConfirmDelete={handleConfirmDelete}
        />
      )}
    </div>
  );
}

    

