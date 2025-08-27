
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, type DocumentData, onSnapshot, type Unsubscribe, getDoc } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, AccommodationType, UserProfile } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { EditAccommodationForm } from '@/components/admin/EditAccommodationForm';
import { AvailabilityCalendar } from '@/components/admin/AvailabilityCalendar';
import { PriceOverrideCalendar } from '@/components/admin/PriceOverrideCalendar';
import { AccommodationAnalytics } from '@/components/admin/AccommodationAnalytics';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldAlert, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mapStoredAmenities } from '@/lib/amenity-icons';
import { ACCOMMODATION_TYPES } from '@/lib/types';
import Link from 'next/link';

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
    console.log("[ManageAccPage] Auth effect: Subscribing.");
    setIsLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        console.log("[ManageAccPage] Auth effect: User found.");
        setCurrentUser(user);
      } else {
        console.log("[ManageAccPage] Auth effect: No user. Redirecting.");
        setCurrentUser(null);
        setUserProfile(null);
        setAccommodation(null);
        toast({ title: "Authentication Required", description: "Please log in to manage accommodations.", variant: "destructive" });
        router.push('/');
        setIsLoading(false);
      }
    });
    return () => {
      console.log("[ManageAccPage] Auth effect: Unsubscribing.");
      unsubscribeAuth();
    }
  }, [router, toast]);

  // Effect for fetching user profile
  useEffect(() => {
    if (!currentUser) {
      if (isLoading && !auth.currentUser) {
        console.log("[ManageAccPage] Profile effect: No currentUser, auth.currentUser also null. Setting isLoading false.");
        setIsLoading(false);
      }
      return;
    }

    console.log(`[ManageAccPage] Profile effect: currentUser (UID: ${currentUser.uid}). Fetching profile.`);
    setIsLoading(true); 
    setError(null);

    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser!.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          console.log(`[ManageAccPage] Profile effect: Profile found. Role: ${profileData.role}`);
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            toast({ title: "Access Denied", description: "You must be an admin.", variant: "destructive" });
            router.push('/');
            setIsLoading(false);
          }
          // If admin, accommodation fetching effect will handle isLoading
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

    fetchUserProfile();
  }, [currentUser, router, toast]);


  // Effect for fetching accommodation data with real-time updates
  useEffect(() => {
    if (!id || !currentUser || !userProfile || userProfile.role !== 'admin') {
      if (isLoading && ((userProfile && userProfile.role !== 'admin') || !currentUser || !id)) {
         console.log("[ManageAccPage] Accommodation effect: Pre-conditions not met for fetching data. Setting isLoading false if it was true.");
         if (isLoading) setIsLoading(false);
      }
      return;
    }
    
    console.log(`[ManageAccPage] Accommodation effect: All checks passed for UID ${currentUser.uid}, Role ${userProfile.role}, AccID ${id}. Setting up listener.`);
    setIsLoading(true);
    setError(null); 

    const accommodationDocRef = doc(db, 'accommodations', id);
    const unsubscribeAccommodation = onSnapshot(accommodationDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as DocumentData;
        console.log(`[ManageAccPage] Accommodation effect: Snapshot received. OwnerID: ${data.ownerId}, Bedrooms: ${data.bedrooms}`);
        if (data.ownerId !== currentUser.uid) {
          setError("Access Denied: You do not own this accommodation.");
          toast({ title: "Access Denied", description: "You can only manage your own accommodations.", variant: "destructive" });
          setAccommodation(null);
          router.push('/admin/dashboard');
        } else {
            const amenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
            ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
            : [];
            
            setAccommodation({
              id: docSnap.id,
              ownerId: data.ownerId,
              resortId: data.resortId,
              name: data.name,
              type: data.type as AccommodationType,
              location: data.location,
              pricePerNight: data.pricePerNight,
              bedrooms: data.bedrooms ?? 0, // Ensure bedrooms is included and defaults to 0
              maxGuests: data.maxGuests,
              description: data.description,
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
      const fetchError = err instanceof Error ? err.message : "Failed to load accommodation data.";
      console.error('[ManageAccPage] Accommodation listener error:', fetchError);
      setError(fetchError);
      toast({ title: "Error", description: fetchError, variant: "destructive" });
      setAccommodation(null); 
      setIsLoading(false); 
    });

    return () => {
      console.log("[ManageAccPage] Accommodation effect: Unsubscribing from accommodation listener.");
      unsubscribeAccommodation();
    }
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
                <ShieldAlert className="h-8 w-8 mr-2" /> { !accommodation ? 'Data Error' : 'Access Denied'}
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
        <div className="mb-6">
            {accommodation.resortId && (
                 <Link href={`/admin/manage-resort/${accommodation.resortId}`} passHref legacyBehavior>
                    <Button variant="outline" size="sm"><ArrowLeft className="mr-2 h-4 w-4" />Back to Resort</Button>
                 </Link>
            )}
        </div>
        <div className="mb-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-4 md:w-auto md:inline-flex mb-6">
              <TabsTrigger value="details">Manage Details</TabsTrigger>
              <TabsTrigger value="availability">Availability</TabsTrigger>
              <TabsTrigger value="manage-price">Manage Price</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
            </TabsList>
            
            <TabsContent value="details">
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
            
            <TabsContent value="availability">
               <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="text-xl">Manage Availability for: {accommodation.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  {accommodation && <AvailabilityCalendar accommodationId={accommodation.id} ownerId={accommodation.ownerId} />}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="manage-price">
               <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="text-xl">Manage Price for: {accommodation.name} - ${accommodation.pricePerNight}/night (Base)</CardTitle>
                </CardHeader>
                <CardContent>
                  {accommodation && <PriceOverrideCalendar 
                                      accommodationId={accommodation.id} 
                                      ownerId={accommodation.ownerId} 
                                      basePricePerNight={accommodation.pricePerNight} 
                                    />}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="analytics">
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="text-xl">View Analytics for: {accommodation.name}</CardTitle>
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
