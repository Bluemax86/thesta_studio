
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, getDoc, type DocumentData } from 'firebase/firestore';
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
    setIsLoading(true); // Start loading as soon as component mounts
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        // setIsLoading will be handled by subsequent effects
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null); // Clear accommodation if user logs out
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Stop loading as we are redirecting
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      // If currentUser becomes null (e.g. logged out), and we weren't already redirecting, ensure loading stops.
      if (!auth.currentUser && isLoading) setIsLoading(false);
      return;
    }

    // If we have a currentUser but no profile yet, ensure we are in a loading state for profile fetch.
    if (!userProfile && isLoading === false) setIsLoading(true);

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
            setIsLoading(false); // Stop loading as we are redirecting
          }
          // If admin, setIsLoading will be handled by accommodation fetching effect
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          router.push('/');
          setIsLoading(false); // Stop loading as we are redirecting
        }
      } catch (err) {
        console.error("Error fetching user profile:", err);
        setError("Failed to load user profile.");
        toast({ title: "Error", description: "Failed to load user profile.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Stop loading on error
      }
    };

    fetchUserProfile();
  }, [currentUser, router, toast]); // Removed isLoading and userProfile from dependencies


  // Effect for fetching accommodation data
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If prerequisites are not met, and we're not already handling a redirect/error from previous effects,
      // ensure loading stops if it was somehow still true.
      if (isLoading && userProfile && userProfile.role !== 'admin') {
        // This specific path means profile loaded, user not admin, error already set, redirect initiated.
      } else if (isLoading && (!currentUser || !userProfile || !id)) {
         // Waiting for user/profile/id, or one of them is missing and should have triggered earlier redirect.
         // If no redirect happened and we are stuck, ensure loading stops.
         // This scenario should ideally be covered by the earlier effects stopping loading.
         // For safety, if profile exists but is not admin, earlier effect handles isLoading.
         // If no currentUser, earlier effect handles isLoading.
         // If no id, this effect shouldn't run yet.
      }
      return;
    }
    
    setIsLoading(true); 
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
            // setIsLoading(false) will be handled by finally
            return;
          }
          const amenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
            ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
            : [];

          setAccommodation({
            id: accommodationDocSnap.id,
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
            rating: data.rating,
            reviewsCount: data.reviewsCount,
          });
        } else {
          setError("Accommodation not found.");
          toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
          router.push('/admin/dashboard');
        }
      } catch (err) {
        console.error("Error fetching accommodation:", err);
        setError("Failed to load accommodation data.");
        toast({ title: "Error", description: "Failed to load accommodation data.", variant: "destructive" });
        // Potentially redirect or let error UI show
      } finally {
        setIsLoading(false);
      }
    };

    fetchAccommodation();

  }, [id, currentUser, userProfile, router, toast]); // Corrected dependencies


  const handleAccommodationUpdated = () => {
    toast({ title: "Accommodation Updated", description: "The accommodation details have been saved." });
    // Optionally, re-fetch or assume UI updates correctly from form state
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
    // This case should ideally be covered by isLoading or error state.
    // If we reach here, it means isLoading is false, no error, but no accommodation.
    // This might happen if a redirect was issued in one of the effects but the component
    // didn't unmount immediately. Or if data fetching somehow resulted in null accommodation without error.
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
