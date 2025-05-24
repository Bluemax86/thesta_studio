
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, getDoc, type DocumentData, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, UserProfile, AccommodationType } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { EditAccommodationForm } from '@/components/admin/EditAccommodationForm';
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
    // setIsLoading(true) is default, no need to set it again here
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        // setIsLoading(false) will be handled by subsequent effects
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Terminal state: no user
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      // If auth effect determined no user, isLoading is already false.
      // If currentUser becomes null later, other effects will handle.
      return;
    }

    // If we have a currentUser but no profile yet, ensure loading is true
    // This handles the case where auth is resolved, but profile fetch is pending
    if (!userProfile) {
        setIsLoading(true); 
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
            setIsLoading(false); // Terminal state: not an admin
          }
          // If admin, accommodation fetching effect will handle setIsLoading(false)
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          router.push('/');
          setIsLoading(false); // Terminal state: profile not found
        }
      } catch (err) {
        console.error("Error fetching user profile:", err);
        setError("Failed to load user profile.");
        toast({ title: "Error", description: "Failed to load user profile.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Terminal state: error fetching profile
      }
    };
    fetchUserProfile();
  }, [currentUser, router, toast]); // Removed userProfile from deps, as this effect sets it.


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If these conditions aren't met, other effects should have set isLoading to false and redirected.
      // Or, if they are still resolving, isLoading is still true.
      return;
    }
    
    // Ensure loading is true before starting snapshot listener setup
    setIsLoading(true); 
    setError(null);

    const accommodationDocRef = doc(db, 'accommodations', id);
    const unsubscribeAccommodation = onSnapshot(accommodationDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentData;
        if (data.ownerId !== currentUser.uid) {
          setError("Access Denied: You do not own this accommodation.");
          toast({ title: "Access Denied", description: "You can only manage your own accommodations.", variant: "destructive" });
          setAccommodation(null); // Clear accommodation data
          router.push('/admin/dashboard');
          setIsLoading(false); // Terminal state: not owner
          return;
        }
        const amenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
          ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
          : [];

        setAccommodation({
          id: docSnap.id,
          ownerId: data.ownerId,
          name: data.name,
          type: data.type as AccommodationType,
          location: data.location,
          pricePerNight: data.pricePerNight,
          maxGuests: data.maxGuests,
          description: data.description,
          thumbnailImage: data.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder',
          images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?data-ai-hint=placeholder view'],
          amenities: mapStoredAmenities(amenitiesFromDb),
          rating: data.rating, // Ensure these exist or provide fallbacks
          reviewsCount: data.reviewsCount, // Ensure these exist or provide fallbacks
        });
        setError(null);
      } else {
        setError("Accommodation not found.");
        toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
        setAccommodation(null); // Clear accommodation data
        router.push('/admin/dashboard');
      }
      setIsLoading(false); // Data loaded or error determined
    }, (err) => {
      console.error("Error fetching accommodation with onSnapshot:", err);
      setError("Failed to load accommodation data.");
      toast({ title: "Error", description: "Failed to load accommodation data.", variant: "destructive" });
      setAccommodation(null); // Clear accommodation data
      setIsLoading(false); // Error occurred
    });

    return () => unsubscribeAccommodation(); // Cleanup listener on unmount

  }, [id, currentUser, userProfile, router, toast]); // userProfile is needed to ensure role check has happened.


  const handleAccommodationUpdated = () => {
    toast({ title: "Accommodation Updated", description: "The accommodation details have been saved." });
    // No need to manually re-fetch, onSnapshot handles updates.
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
    // This state might be reached if an error occurred and set accommodation to null,
    // or if data is still truly loading (though isLoading should cover that).
    // It's a fallback.
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
           <Loader2 className="h-12 w-12 animate-spin text-primary" />
           <p className="ml-4 text-lg">Preparing accommodation data...</p>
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
