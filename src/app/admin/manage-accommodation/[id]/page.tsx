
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
    setIsLoading(true); 
    console.log("[ManageAccommodationPage] Auth effect: Subscribing to onAuthStateChanged.");
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        console.log(`[ManageAccommodationPage] Auth effect: User found (UID: ${user.uid}). Setting currentUser.`);
        setCurrentUser(user);
      } else {
        console.log("[ManageAccommodationPage] Auth effect: No user found. Redirecting to /.");
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); 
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
      // If still loading and no current user yet (but auth might be pending), don't prematurely stop loading.
      // If auth explicitly determined no user (handled by first effect), isLoading would already be false.
      return;
    }
    
    // Only set isLoading true here if we are genuinely starting profile fetch.
    // It might already be true from the auth effect.
    if (!userProfile && !isLoading) setIsLoading(true); 
    setError(null);
    console.log(`[ManageAccommodationPage] Profile effect: currentUser detected (UID: ${currentUser.uid}). Fetching profile.`);

    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          console.log(`[ManageAccommodationPage] Profile effect: Profile found for UID ${currentUser.uid}, Role: ${profileData.role}`);
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            toast({ title: "Access Denied", description: "You must be an admin.", variant: "destructive" });
            router.push('/');
            setIsLoading(false); 
          }
          // If user is admin, isLoading remains true for accommodation fetching or is set false by that effect's finally block.
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          console.warn(`[ManageAccommodationPage] Profile effect: User profile not found for UID ${currentUser.uid}. Redirecting.`);
          router.push('/');
          setIsLoading(false);
        }
      } catch (err) {
        console.error('[ManageAccommodationPage] Profile effect: Error fetching user profile:', err);
        const fetchError = err instanceof Error ? err.message : "Failed to load user profile.";
        setError(fetchError);
        toast({ title: "Error", description: fetchError, variant: "destructive" });
        router.push('/');
        setIsLoading(false); 
      }
      // Don't set isLoading false here; let the accommodation fetching effect handle the final isLoading state.
    };
    fetchUserProfile();
  }, [currentUser, router, toast]); // Removed isLoading, userProfile from deps


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If prerequisites are not met, and we are still in a loading state from previous effects,
      // ensure we eventually stop loading if this path is terminal for data loading.
      if (isLoading && ((userProfile && userProfile.role !== 'admin') || !currentUser)) {
         console.log("[ManageAccommodationPage] Accommodation effect: Prerequisites not met. Setting isLoading false.");
         setIsLoading(false);
      }
      return;
    }
    
    console.log(`[ManageAccommodationPage] Accommodation effect: Fetching accommodation (ID: ${id}) for admin (UID: ${currentUser.uid}).`);
    if (!isLoading) setIsLoading(true); 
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
        } else {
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
            description: data.description, // Ensure this is the long one
            thumbnailImage: data.thumbnailImage || 'https://placehold.co/300x200.png?data-ai-hint=placeholder',
            images: data.images && data.images.length > 0 ? data.images : ['https://placehold.co/600x400.png?data-ai-hint=placeholder view'],
            amenities: mapStoredAmenities(amenitiesFromDb),
            rating: data.rating || 0,
            reviewsCount: data.reviewsCount || 0,
            });
            setError(null);
        }
      } else {
        setError("Accommodation not found.");
        toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
        setAccommodation(null); 
        router.push('/admin/dashboard');
      }
      setIsLoading(false); 
    }, (err) => {
      console.error("[ManageAccommodationPage] Accommodation effect: Error fetching accommodation with onSnapshot:", err);
      const fetchError = err instanceof Error ? err.message : "Failed to load accommodation data.";
      setError(fetchError);
      toast({ title: "Error", description: fetchError, variant: "destructive" });
      setAccommodation(null); 
      setIsLoading(false); 
    });

    return () => {
      console.log("[ManageAccommodationPage] Accommodation effect: Unsubscribing from accommodation listener.");
      unsubscribeAccommodation();
    };
  }, [id, currentUser, userProfile, router, toast]); 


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
        <div className="mb-6 flex items-center">
          <Button variant="outline" size="icon" asChild className="mr-6">
            <Link href="/admin/dashboard" aria-label="Back to Dashboard">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3 md:w-auto md:inline-flex">
              <TabsTrigger value="details">Manage Details</TabsTrigger>
              <TabsTrigger value="availability">Availability</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
            </TabsList>
            
            <TabsContent value="details" className="mt-6">
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="text-xl">{pageTitle}</CardTitle>
                </CardHeader>
                <CardContent>
                  <EditAccommodationForm 
                    accommodation={accommodation} 
                    onAccommodationUpdated={handleAccommodationUpdated}
                  />
                </CardContent>
              </Card>
            </TabsContent>
            
            <TabsContent value="availability" className="mt-6">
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

            <TabsContent value="analytics" className="mt-6">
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
        </div>
      </main>
    </div>
  );
}
