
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
import { Table, TableBody, TableCell, TableHead, TableHeader as ShadTableHeader, TableRow } from '@/components/ui/table'; // Renamed TableHeader to avoid conflict
import { useToast } from '@/hooks/use-toast';
import { mapStoredAmenities } from '@/lib/amenity-icons'; // For potential future use if displaying amenities

export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accommodations, setAccommodations] = useState<Accommodation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setIsLoading(false);
        router.push('/'); // Redirect to home if not logged in
      }
    });
    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    const fetchProfileAndAccommodations = async () => {
      if (currentUser) {
        try {
          const profileDocRef = doc(db, 'profiles', currentUser.uid);
          const profileDocSnap = await getDoc(profileDocRef);

          if (profileDocSnap.exists()) {
            const profileData = profileDocSnap.data() as UserProfile;
            setUserProfile(profileData);

            if (profileData.role === 'admin') {
              // Fetch accommodations
              const accommodationsColRef = collection(db, 'accommodations');
              const q = query(accommodationsColRef, orderBy('name')); // Order by name for consistency
              const querySnapshot = await getDocs(q);
              const fetchedAccommodations = querySnapshot.docs.map(docSnap => {
                const data = docSnap.data();
                // Ensure amenities are correctly mapped, even if not displayed in this table yet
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
            } else {
              setError('Access Denied. You do not have admin privileges.');
              router.push('/'); // Redirect if not admin
            }
          } else {
            setError('User profile not found.');
            router.push('/'); // Redirect if profile not found
          }
        } catch (err) {
          console.error('Error fetching data:', err);
          setError('Failed to load dashboard data. Please try again.');
          if (err instanceof Error) {
            toast({ title: "Error", description: err.message, variant: "destructive"});
          }
        } finally {
          setIsLoading(false);
        }
      }
    };

    if (currentUser) {
      fetchProfileAndAccommodations();
    } else if (!auth.currentUser && !isLoading) { // If no user is actively being checked, and not loading
        router.push('/');
    }
  }, [currentUser, router, toast, isLoading]);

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

  if (error || (userProfile && userProfile.role !== 'admin')) {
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
              <p>{error || 'You do not have permission to view this page.'}</p>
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
            <Button onClick={handleAddAccommodation} size="lg">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Accommodation
            </Button>
          </CardHeader>
          <CardContent>
            {accommodations.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No accommodations found. Click "Add New Accommodation" to get started.</p>
            ) : (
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
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
