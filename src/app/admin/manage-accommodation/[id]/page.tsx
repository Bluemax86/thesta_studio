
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
        // isLoading remains true, profile fetch will handle it
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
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
      // If auth effect found a user, isLoading is true, and this effect will proceed.
      // If auth effect already set isLoading to false (no user), this means we've already decided to redirect, so exit.
      if (!isLoading) return; 
    }
    
    // Ensure isLoading is true if we are about to fetch profile, unless we are already redirecting.
    if (!isLoading) setIsLoading(true);
    setError(null);

    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser!.uid); // currentUser is checked above
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            toast({ title: "Access Denied", description: "You must be an admin.", variant: "destructive" });
            router.push('/');
            setIsLoading(false);
          }
          // If admin, isLoading remains true for accommodation fetching or is set false by that effect's finally block.
        } else {
          setError("User profile not found.");
          toast({ title: "Profile Error", description: "User profile not found.", variant: "destructive" });
          router.push('/');
          setIsLoading(false);
        }
      } catch (err) {
        const fetchError = err instanceof Error ? err.message : "Failed to load user profile.";
        setError(fetchError);
        toast({ title: "Error", description: fetchError, variant: "destructive" });
        router.push('/');
        setIsLoading(false);
      }
    };

    if (currentUser) {
        fetchUserProfile();
    }
    // This effect depends only on currentUser. 
    // isLoading is managed internally or by subsequent effects.
  }, [currentUser, router, toast]);


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      // If we are already in an error state or missing prerequisites, and not loading, don't start loading.
      // If loading was true from previous step, it will be set false if criteria not met.
      if (isLoading && ((userProfile && userProfile.role !== 'admin') || !currentUser || !id )) {
         setIsLoading(false);
      }
      return;
    }
    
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
          setIsLoading(false);
        } else {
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
            setIsLoading(false);
        }
      } else {
        setError("Accommodation not found.");
        toast({ title: "Not Found", description: "The requested accommodation could not be found.", variant: "destructive" });
        setAccommodation(null); 
        router.push('/admin/dashboard');
        setIsLoading(false);
      }
    }, (err) => {
      const fetchError = err instanceof Error ? err.message : "Failed to load accommodation data.";
      setError(fetchError);
      toast({ title: "Error", description: fetchError, variant: "destructive" });
      setAccommodation(null); 
      setIsLoading(false);
    });

    return () => unsubscribeAccommodation();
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
          <Button variant="outline" size="icon" asChild className="mr-6 flex-shrink-0">
            <Link href="/admin/dashboard" aria-label="Back to Dashboard">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-grow min-w-0"> {/* Added min-w-0 here */}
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
