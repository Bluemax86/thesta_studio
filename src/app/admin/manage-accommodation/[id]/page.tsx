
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
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        // isLoading remains true, profile fetching is next
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Auth check complete, no user
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      // If no current user (e.g., after logout or initial load before auth state is known),
      // and if we were previously loading, ensure isLoading is set to false.
      // The auth effect already handles setting isLoading false if onAuthStateChanged determines no user.
      if (isLoading && !auth.currentUser) setIsLoading(false);
      return;
    }
    
    // If currentUser exists but no profile yet, ensure we are in a loading state
    if (!userProfile && !isLoading) setIsLoading(true); 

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
            setIsLoading(false); // Not an admin, stop loading
          }
          // If admin, isLoading remains true, accommodation fetching effect will proceed
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          router.push('/');
          setIsLoading(false); // No profile, stop loading
        }
      } catch (err) {
        console.error("Error fetching user profile:", err);
        setError("Failed to load user profile.");
        toast({ title: "Error", description: "Failed to load user profile.", variant: "destructive" });
        router.push('/');
        setIsLoading(false); // Error, stop loading
      }
    };
    fetchUserProfile();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, router, toast]); // userProfile is set by this effect, so not a dependency.


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    // Guard clause: ensure all necessary data is available before proceeding
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If prerequisites are not met, and we were in a loading state from previous effects,
      // but won't proceed to fetch accommodation, set isLoading to false.
      if (isLoading && (!id || (currentUser && !userProfile) || (userProfile && userProfile.role !== 'admin'))) {
        setIsLoading(false);
      }
      return;
    }
    
    // At this point, user is an admin and we have an ID.
    // Ensure isLoading is true before onSnapshot setup if it wasn't already.
    if (!isLoading) setIsLoading(true);
    setError(null); // Clear previous errors

    const accommodationDocRef = doc(db, 'accommodations', id);
    const unsubscribeAccommodation = onSnapshot(accommodationDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentData;
        // Verify ownership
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
      setIsLoading(false); // Data processed or error handled, stop loading
    }, (err) => {
      console.error("Error fetching accommodation with onSnapshot:", err);
      setError("Failed to load accommodation data.");
      toast({ title: "Error", description: "Failed to load accommodation data.", variant: "destructive" });
      setAccommodation(null); 
      setIsLoading(false); // Error occurred, stop loading
    });

    return () => {
      unsubscribeAccommodation();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, currentUser, userProfile, router, toast]); // Dependencies that trigger re-fetch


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
          <h1 className="text-2xl font-semibold">Manage: {accommodation.name}</h1>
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
                <CardTitle className="text-xl">Edit Accommodation Details</CardTitle>
                <CardDescription>Modify the information for {accommodation.name}.</CardDescription>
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

    