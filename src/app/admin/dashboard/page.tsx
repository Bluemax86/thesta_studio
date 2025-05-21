
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, collection, getDocs, query, orderBy } from 'firebase/firestore';
import Image from 'next/image';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Accommodation } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Loader2, ShieldAlert } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader as ShadTableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { mapStoredAmenities } from '@/lib/amenity-icons';

export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accommodations, setAccommodations] = useState<Accommodation[]>([]);
  const [isLoading, setIsLoading] = useState(true); // Start true until auth and profile are checked
  const [error, setError] = useState<string | null>(null);

  // Effect to handle Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        // Profile fetching will be handled by the next useEffect,
        // isLoading remains true until profile is fetched or fails.
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setIsLoading(false); // Auth check complete, no user
        router.push('/');
      }
    });
    return () => unsubscribe();
  }, [router]);

  // Effect to fetch user profile and accommodations if authenticated
  useEffect(() => {
    const fetchProfileAndAccommodations = async () => {
      if (!currentUser) {
        // This case should ideally be caught by onAuthStateChanged redirecting,
        // but as a safeguard, if currentUser becomes null here, stop loading.
        if (!auth.currentUser) { // check if auth state is truly null
            setIsLoading(false);
            router.push('/');
        }
        return;
      }

      // We have a currentUser, now fetch their profile
      // setIsLoading(true); // Already true by default or kept true from auth check
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);

        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);

          if (profileData.role === 'admin') {
            // User is admin, fetch accommodations
            const accommodationsColRef = collection(db, 'accommodations');
            const q = query(accommodationsColRef, orderBy('name'));
            const querySnapshot = await getDocs(q);
            const fetchedAccommodations = querySnapshot.docs.map(docSnap => {
              const data = docSnap.data();
              const storedAmenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
                ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
                : [];
              return {
                id: docSnap.id,
                name: data.name,
                type: data.type,
                location: data.location,
                pricePerNight: data.pricePerNight,
                rating: data.rating,
                reviewsCount: data.reviewsCount,
                maxGuests: data.maxGuests,
                title: data.title,
                description: data.description,
                thumbnailImage: data.thumbnailImage,
                images: data.images || [],
                amenities: mapStoredAmenities(storedAmenitiesFromDb),
              } as Accommodation;
            });
            setAccommodations(fetchedAccommodations);
            setError(null); // Clear any previous error
          } else {
            setError('Access Denied. You do not have admin privileges.');
            router.push('/'); // Redirect if not admin
          }
        } else {
          setError('User profile not found.');
          router.push('/'); // Redirect if profile not found
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError('Failed to load dashboard data. Please try again.');
        if (err instanceof Error) {
          toast({ title: "Error", description: err.message, variant: "destructive" });
        }
        // Potentially redirect on critical errors, or let error boundary show
      } finally {
        setIsLoading(false); // All checks and fetches are done
      }
    };

    if (currentUser) {
      fetchProfileAndAccommodations();
    }
    // If currentUser is null, the first useEffect already handles redirection
    // and setting isLoading to false.

  }, [currentUser, router, toast]); // Only currentUser, router, toast as main deps

  const handleAddAccommodation = () => {
    toast({
      title: 'Add Accommodation',
      description: 'Functionality to add a new accommodation will be implemented here or on a new page.',
    });
    // Example: router.push('/admin/accommodations/new');
  };

  const handleEditAccommodation = (accommodationId: string) => {
    toast({
      title: 'Edit Accommodation',
      description: `Functionality to edit accommodation ID: ${accommodationId} will be implemented here.`,
    });
    // Example: router.push(`/admin/accommodations/edit/${accommodationId}`);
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

  // Error state or non-admin state should be caught before rendering the main dashboard
  // The redirects router.push('/') should handle this.
  // If error is set AND user wasn't redirected (e.g. admin but data fetch failed for accommodations)
  if (error && (!userProfile || userProfile.role !== 'admin')) {
     return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center justify-center text-destructive">
                <ShieldAlert className="h-8 w-8 mr-2" /> {error === 'User profile not found.' || error.includes('Access Denied') ? 'Access Denied' : 'Error'}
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
  
  // Final check: if somehow we are past loading, no error, but user isn't admin (should be rare due to redirects)
  if (!userProfile || userProfile.role !== 'admin') {
    // This state should ideally not be reached if redirects are working.
    // It acts as a final safety net if a non-admin somehow bypasses earlier checks without isLoading being true.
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
                  <p>You do not have permission to view this page.</p>
                  <Button onClick={() => router.push('/')} className="mt-4">Go to Homepage</Button>
                </CardContent>
              </Card>
            </div>
      </div>
    );
  }


  // If loading is false, no error, and user is admin, render dashboard:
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
            <Button onClick={handleAddAccommodation} size="lg">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Accommodation
            </Button>
          </CardHeader>
          <CardContent>
            {error && ( // Display error related to fetching accommodations if user is admin
              <div className="mb-4 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-md">
                <p className="font-semibold">Could not load accommodations:</p>
                <p>{error}</p>
              </div>
            )}
            {accommodations.length === 0 && !error ? (
              <p className="text-muted-foreground text-center py-8">No accommodations found. Click "Add New Accommodation" to get started.</p>
            ) : !error && accommodations.length > 0 ? (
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
                    {accommodations.map((acc) => (
                      <TableRow key={acc.id}>
                        <TableCell>
                          <div className="w-16 h-12 relative rounded overflow-hidden">
                            <Image
                              src={acc.thumbnailImage.split('?')[0]}
                              alt={acc.name}
                              layout="fill"
                              objectFit="cover"
                              data-ai-hint={new URLSearchParams(acc.thumbnailImage.split('?')[1] || '').get('data-ai-hint') || 'accommodation thumbnail'}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{acc.name}</TableCell>
                        <TableCell>{acc.type}</TableCell>
                        <TableCell>{acc.location}</TableCell>
                        <TableCell className="text-right text-accent font-semibold">${acc.pricePerNight}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEditAccommodation(acc.id)}
                            aria-label={`Edit ${acc.name}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : null }
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
