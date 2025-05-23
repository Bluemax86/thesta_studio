
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, getDoc, DocumentData } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, UserProfile } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { EditAccommodationForm } from '@/components/admin/EditAccommodationForm'; // To be created
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { mapStoredAmenities } from '@/lib/amenity-icons';

export default function ManageAccommodationPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();

  const id = params.id as string;

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [accommodation, setAccommodation] = useState<Accommodation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Effect for auth state
  useEffect(() => {
    setIsLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false);
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      // If currentUser becomes null after initial check (e.g. logged out in another tab)
      if (!isLoading && userProfile) { // if we previously had a profile
         setUserProfile(null);
         toast({ title: "Session Expired", description: "Please log in again.", variant: "destructive" });
         router.push('/');
      }
      return;
    }

    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            toast({ title: "Access Denied", description: "You must be an admin.", variant: "destructive" });
            router.push('/');
          }
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          router.push('/');
        }
      } catch (err) {
        console.error("Error fetching user profile:", err);
        setError("Failed to load user profile.");
        toast({ title: "Error", description: "Failed to load user profile.", variant: "destructive" });
        router.push('/');
      }
    };

    fetchUserProfile();
  }, [currentUser, router, toast, isLoading, userProfile]);


  // Effect for fetching accommodation data
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      if (currentUser && userProfile && userProfile.role !== 'admin' && !error) {
         // This state means profile is loaded, user is not admin, error not yet set from profile check
         // It will be handled by the profile effect's redirect.
      } else if (!currentUser && !isLoading) {
         // Already handled by auth effect
      } else if (currentUser && !userProfile && !isLoading) {
        // Waiting for profile to load or profile fetch failed
      }
      return;
    }
    
    setIsLoading(true); // Set loading true before fetching accommodation
    setError(null);

    const fetchAccommodation = async () => {
      try {
        const accommodationDocRef = doc(db, 'accommodations', id);
        const accommodationDocSnap = await getDoc(accommodationDocRef);

        if (accommodationDocSnap.exists()) {
          const data = accommodationDocSnap.data() as DocumentData;
          if (data.ownerId !== currentUser.uid) {
            setError("Access Denied: You do not own this accommodation.");
            toast({ title: "Access Denied", description: "You can only manage your own accommodations.", variant: "destructive" });
            router.push('/admin/dashboard');
            return;
          }
          const amenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
            ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
            : [];

          setAccommodation({
            id: accommodationDocSnap.id,
            ownerId: data.ownerId,
            name: data.name,
            type: data.type,
            location: data.location,
            pricePerNight: data.pricePerNight,
            maxGuests: data.maxGuests,
            description: data.description,
            thumbnailImage: data.thumbnailImage || 'https://placehold.co/300x200.png?text=No+Image&data-ai-hint=placeholder',
            images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?text=No+Image&data-ai-hint=placeholder+view'],
            amenities: mapStoredAmenities(amenitiesFromDb), // mapStoredAmenities expects {name:string}[]
            rating: data.rating,
            reviewsCount: data.reviewsCount,
          } as Accommodation);
        } else {
          setError("Accommodation not found.");
          toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
          router.push('/admin/dashboard');
        }
      } catch (err) {
        console.error("Error fetching accommodation:", err);
        setError("Failed to load accommodation data.");
        toast({ title: "Error", description: "Failed to load accommodation data.", variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchAccommodation();

  }, [id, currentUser, userProfile, router, toast, error, isLoading]);


  const handleAccommodationUpdated = () => {
    toast({ title: "Accommodation Updated", description: "The accommodation details have been saved." });
    // Optionally, re-fetch or assume UI updates correctly from form state
    // For simplicity, we can just show a toast. For a full refresh:
    // router.push(`/admin/manage-accommodation/${id}?refresh=${Date.now()}`); // Force re-fetch
    // Or ideally, the form component updates local state which re-renders.
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading Accommodation Data...</p>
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
            <CardHeader>
              <CardTitle className="flex items-center justify-center text-destructive">
                <ShieldAlert className="h-8 w-8 mr-2" /> Error
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p>{error}</p>
              <Button onClick={() => router.push('/admin/dashboard')} className="mt-6">Back to Dashboard</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!accommodation) {
    // This case should ideally be covered by isLoading or error state,
    // but as a fallback:
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <p className="text-lg text-muted-foreground">Accommodation data not available.</p>
        </div>
      </div>
    );
  }


  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="mb-6">
          <Button variant="outline" asChild>
            <Link href="/admin/dashboard">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Link>
          </Button>
        </div>
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl">Manage: {accommodation.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <EditAccommodationForm 
              accommodation={accommodation} 
              onAccommodationUpdated={handleAccommodationUpdated}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
