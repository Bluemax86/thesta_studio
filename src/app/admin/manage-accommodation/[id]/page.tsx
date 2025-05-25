
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, type DocumentData, onSnapshot, type Unsubscribe, getDoc } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, UserProfile } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { EditAccommodationForm } from '@/components/admin/EditAccommodationForm';
import { AvailabilityCalendar } from '@/components/admin/AvailabilityCalendar';
import { AccommodationAnalytics } from '@/components/admin/AccommodationAnalytics';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  const [activeTab, setActiveTab] = useState("details");


  // Effect for auth state
  useEffect(() => {
    setIsLoading(true); // Initial loading state for auth check
    console.log("[ManageAccommodationPage] Auth effect: Subscribing to onAuthStateChanged.");
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        console.log(`[ManageAccommodationPage] Auth effect: User found (UID: ${user.uid}). Setting currentUser.`);
        setCurrentUser(user);
        // isLoading remains true, profile fetching will happen next.
      } else {
        console.log("[ManageAccommodationPage] Auth effect: No user found. Redirecting to /.");
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // No user, loading sequence for this page is over.
      }
    });
    return () => {
      console.log("[ManageAccommodationPage] Auth effect: Unsubscribing from onAuthStateChanged.");
      unsubscribeAuth();
    }
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      // This can happen if the auth effect hasn't run yet, or if auth determined no user.
      // If isLoading is true and auth.currentUser is null, it means the first effect determined no user.
      if (isLoading && !auth.currentUser) {
          console.log("[ManageAccommodationPage] Profile effect: No currentUser, auth.currentUser also null. Setting isLoading false from profile effect pre-check.");
          setIsLoading(false);
      }
      return;
    }
    
    // If we reach here, currentUser exists. Start fetching profile.
    // No need to check !isLoading here to set it true, just set it true as we begin.
    console.log(`[ManageAccommodationPage] Profile effect: currentUser detected (UID: ${currentUser.uid}). Fetching profile.`);
    setIsLoading(true); // Explicitly set loading before async operation for profile
    setError(null);

    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          console.log(`[ManageAccommodationPage] Profile effect: Profile found for UID ${currentUser.uid}, Role: ${profileData.role}`);
          setUserProfile(profileData); // This will trigger the accommodation fetching effect if role is admin
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            toast({ title: "Access Denied", description: "You must be an admin.", variant: "destructive" });
            router.push('/');
            setIsLoading(false); // Terminal action for this effect
          }
          // If user is admin, isLoading remains true; accommodation fetching effect will handle setting it false.
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          console.warn(`[ManageAccommodationPage] Profile effect: User profile not found for UID ${currentUser.uid}. Redirecting.`);
          router.push('/');
          setIsLoading(false); // Terminal action for this effect
        }
      } catch (err) {
        console.error('[ManageAccommodationPage] Profile effect: Error fetching user profile:', err);
        const fetchError = err instanceof Error ? err.message : "Failed to load user profile.";
        setError(fetchError);
        toast({ title: "Error", description: fetchError, variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Terminal action for this effect
      }
    };
    fetchUserProfile();
  }, [currentUser, router, toast]); // Removed isLoading and userProfile from dependencies


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If prerequisites aren't met.
      // If isLoading is true, it means a previous step was expecting this one to complete.
      // If this step can't proceed, ensure isLoading is false.
      if (isLoading && userProfile && userProfile.role !== 'admin') { // Specifically if profile loaded but not admin
        console.log("[ManageAccommodationPage] Accommodation effect: Prerequisites not met (not admin or missing ID/user). Setting isLoading false.");
        setIsLoading(false);
      } else if (isLoading && !userProfile && currentUser) {
        // Profile is still loading or failed, but this effect was triggered somehow.
        // The profile effect should handle setting isLoading false in its error/redirect paths.
        // So we might not need to do anything here if profile is not loaded.
      }
      return;
    }
    
    console.log(`[ManageAccommodationPage] Accommodation effect: Fetching accommodation (ID: ${id}) for admin (UID: ${currentUser.uid}).`);
    setIsLoading(true); // This effect is now responsible for loading.
    setError(null); 

    const accommodationDocRef = doc(db, 'accommodations', id);
    const unsubscribeAccommodation = onSnapshot(accommodationDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentData;
        if (data.ownerId !== currentUser.uid) {
          setError("Access Denied: You do not own this accommodation.");
          toast({ title: "Access Denied", description: "You can only manage your own accommodations.", variant: "destructive" });
          setAccommodation(null);
          router.push('/admin/dashboard');
          setIsLoading(false); 
          return;
        }

        const amenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
          ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
          : [];
        
        console.log(`[ManageAccommodationPage] Accommodation effect: Accommodation data received for ID: ${docSnap.id}`);
        setAccommodation({
          id: docSnap.id,
          ownerId: data.ownerId,
          name: data.name,
          type: data.type,
          location: data.location,
          pricePerNight: data.pricePerNight,
          maxGuests: data.maxGuests,
          description: data.description,
          thumbnailImage: data.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder',
          images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?data-ai-hint=placeholder view'],
          amenities: mapStoredAmenities(amenitiesFromDb),
          rating: data.rating || 0,
          reviewsCount: data.reviewsCount || 0,
        });
        setError(null);
      } else {
        setError("Accommodation not found.");
        toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
        setAccommodation(null); 
        router.push('/admin/dashboard');
      }
      setIsLoading(false); // Data processed or not found, loading is complete.
    }, (err) => {
      console.error("[ManageAccommodationPage] Accommodation effect: Error fetching accommodation with onSnapshot:", err);
      const fetchError = err instanceof Error ? err.message : "Failed to load accommodation data.";
      setError(fetchError);
      toast({ title: "Error", description: fetchError, variant: "destructive" });
      setAccommodation(null); 
      setIsLoading(false); // Error occurred, loading is complete.
    });

    return () => {
      console.log("[ManageAccommodationPage] Accommodation effect: Unsubscribing from accommodation listener.");
      unsubscribeAccommodation();
    };
  }, [id, currentUser, userProfile, router, toast]); // userProfile is a valid dependency. isLoading removed.


  const handleAccommodationUpdated = () => {
    toast({ title: "Accommodation Updated", description: "The accommodation details have been saved." });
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

  if (!currentUser || !userProfile || userProfile.role !== 'admin' || !accommodation) {
    // This state should ideally be covered by isLoading or error state, but as a fallback:
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
           <Card className="max-w-md mx-auto shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center justify-center text-destructive">
                <ShieldAlert className="h-8 w-8 mr-2" /> {accommodation ? 'Access Denied' : 'Data Error'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p>{!currentUser ? "Not authenticated." : (!userProfile ? "Profile not loaded." : (userProfile.role !== 'admin' ? "Not an admin." : "Accommodation data could not be loaded or you do not own this accommodation."))}</p>
              <Button onClick={() => router.push('/admin/dashboard')} className="mt-6">Back to Dashboard</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const pageTitle = `Manage: ${accommodation.name}`;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="mb-6 flex justify-between items-center">
          <Button variant="outline" asChild>
            <Link href="/admin/dashboard">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold">{pageTitle}</h1>
        </div>
        
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 md:w-auto md:inline-flex mb-6">
            <TabsTrigger value="details">Manage Details</TabsTrigger>
            <TabsTrigger value="availability">Availability</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>
          
          <TabsContent value="details">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl">{pageTitle}</CardTitle>
                {/* CardDescription removed as per request */}
              </CardHeader>
              <CardContent>
                <EditAccommodationForm 
                  accommodation={accommodation} 
                  onAccommodationUpdated={handleAccommodationUpdated}
                />
              </CardContent>
            </Card>
          </TabsContent>
          
          <TabsContent value="availability">
             <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl">Manage Availability</CardTitle>
                <CardDescription>Set available dates, block off periods, or manage pricing for {accommodation.name}.</CardDescription>
              </CardHeader>
              <CardContent>
                {accommodation && <AvailabilityCalendar accommodationId={accommodation.id} ownerId={accommodation.ownerId} />}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="text-xl">View Analytics</CardTitle>
                <CardDescription>Review performance data and insights for {accommodation.name}.</CardDescription>
              </CardHeader>
              <CardContent>
                <AccommodationAnalytics accommodationId={accommodation.id} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
    

    
