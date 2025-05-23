
"use client";

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, collection, getDocs, query, orderBy, deleteDoc, writeBatch, where } from 'firebase/firestore';
import Image from 'next/image';
import Link from 'next/link';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Accommodation, AccommodationType } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PlusCircle, MoreVertical, Trash2, Edit } from 'lucide-react';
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
import { Loader2, ShieldAlert } from 'lucide-react';


export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accommodations, setAccommodations] = useState<Accommodation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [accommodationToDelete, setAccommodationToDelete] = useState<Accommodation | null>(null);


  const fetchAccommodations = useCallback(async (adminUid: string) => {
    if (!adminUid) {
        setError("Admin user ID not available to fetch accommodations.");
        setIsDataLoading(false);
        return;
    }
    setIsDataLoading(true);
    setError(null);
    try {
      const accommodationsColRef = collection(db, 'accommodations');
      // Filter accommodations by ownerId
      const q = query(accommodationsColRef, where('ownerId', '==', adminUid), orderBy('name'));
      const querySnapshot = await getDocs(q);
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
          rating: data.rating,
          reviewsCount: data.reviewsCount,
          maxGuests: data.maxGuests,
          description: data.description,
          thumbnailImage: data.thumbnailImage || 'https://placehold.co/80x60.png?text=No+Image&data-ai-hint=thumbnail',
          images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?text=No+Image&data-ai-hint=placeholder'],
          amenities: mapStoredAmenities(storedAmenitiesFromDb),
        } as Accommodation;
      });
      setAccommodations(fetchedAccommodations);
    } catch (err) {
      console.error('Error fetching accommodations:', err);
      const fetchErrorMsg = err instanceof Error ? err.message : 'Failed to load accommodations.';
      setError(fetchErrorMsg);
      toast({ title: "Error", description: fetchErrorMsg, variant: "destructive" });
    } finally {
      setIsDataLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setIsLoading(false);
        router.push('/');
      }
    });
    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    const fetchProfileAndInitialData = async () => {
      if (!currentUser) {
        if (!auth.currentUser) { // Check if auth is truly not initialized yet
            setIsLoading(false);
        }
        return;
      }

      setIsLoading(true); // Set loading true at the beginning of data fetching
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);

        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);

          if (profileData.role === 'admin') {
            await fetchAccommodations(currentUser.uid); // Pass current user's UID
          } else {
            setError('Access Denied. You do not have admin privileges.');
            router.push('/');
          }
        } else {
          setError('User profile not found.');
          router.push('/');
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        const dashboardErrorMsg = err instanceof Error ? err.message : 'Failed to load dashboard data.';
        setError(dashboardErrorMsg);
        toast({ title: "Error", description: dashboardErrorMsg, variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    if (currentUser) {
      fetchProfileAndInitialData();
    } else if (!auth.currentUser && !isLoading) { // Avoid pushing if initial loading check is in progress
        router.push('/');
    }
  }, [currentUser, router, toast, fetchAccommodations, isLoading]); // isLoading was missing as dependency


  const handleAddAccommodationClick = () => {
    setIsAddDialogOpen(true);
  };

  const handleAccommodationAdded = () => {
    setIsAddDialogOpen(false);
    if (currentUser?.uid) {
      fetchAccommodations(currentUser.uid);
    }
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

    setIsDataLoading(true);
    try {
      // 1. Delete associated availability documents, also checking ownerId
      const availabilityQuery = query(
        collection(db, "availability"),
        where("accommodationId", "==", accommodationToDelete.id),
        where("ownerId", "==", currentUser.uid) // Ensure admin owns these availability records
      );
      const availabilitySnapshot = await getDocs(availabilityQuery);
      const batch = writeBatch(db);
      availabilitySnapshot.forEach(doc => {
        batch.delete(doc.ref);
      });
      await batch.commit();
      toast({ title: "Availability Cleared", description: `Availability records for ${accommodationToDelete.name} deleted.` });

      // 2. Delete the accommodation document
      await deleteDoc(doc(db, 'accommodations', accommodationToDelete.id));
      
      toast({ title: "Accommodation Deleted", description: `${accommodationToDelete.name} has been successfully deleted.` });
      setAccommodationToDelete(null);
      setIsDeleteDialogOpen(false);
      fetchAccommodations(currentUser.uid);
    } catch (error) {
      console.error('Error deleting accommodation:', error);
      const deleteErrorMsg = error instanceof Error ? error.message : 'Failed to delete accommodation.';
      toast({ title: "Deletion Error", description: deleteErrorMsg, variant: "destructive" });
    } finally {
      setIsDataLoading(false);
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
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center justify-center text-destructive">
                <ShieldAlert className="h-8 w-8 mr-2" /> {error.includes('Access Denied') || error.includes('profile not found') ? 'Access Denied' : 'Error'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p>{error}</p>
              <Button onClick={() => router.push('/')} className="mt-4">Go to Homepage</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!userProfile || userProfile.role !== 'admin') {
    // This condition is reached if isLoading is false but profile check failed or user is not admin
    // It might be redundant if error state already covers this, but good as a fallback.
    return (
         <div className="flex flex-col min-h-screen">
            <AppHeader />
            <div className="flex-grow container mx-auto px-4 py-8 text-center">
              <Card className="max-w-md mx-auto">
                <CardHeader>
                  <CardTitle className="flex items-center justify-center text-destructive">
                    <ShieldAlert className="h-8 w-8 mr-2" /> Access Denied
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p>You do not have permission to view this page. Ensure you are logged in with an admin account.</p>
                  <Button onClick={() => router.push('/')} className="mt-4">Go to Homepage</Button>
                </CardContent>
              </Card>
            </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-2xl">Admin Dashboard</CardTitle>
              <CardDescription>Manage accommodations for Thesta.</CardDescription>
            </div>
            <Button onClick={handleAddAccommodationClick} size="lg">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Accommodation
            </Button>
          </CardHeader>
          <CardContent>
            {isDataLoading && (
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
            {!isDataLoading && !error && accommodations.length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <ShadTableHeader>
                    <TableRow>
                      <TableHead className="w-[80px]">Image</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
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
                          <TableCell>{acc.location}</TableCell>
                          <TableCell className="text-right text-accent font-semibold">${acc.pricePerNight}</TableCell>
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
