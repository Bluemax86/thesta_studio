
"use client";

import { useEffect, useState, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { doc, getDoc, collection, getDocs, query, orderBy } from "firebase/firestore";
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { db, auth } from "@/lib/firebase";
import type { Business, UserProfile, Place } from "@/lib/types";

import { AppHeader } from "@/components/layout/AppHeader";
import { EditBusinessForm } from "@/components/admin/EditBusinessForm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GenerateVideoButtonCard } from "@/components/admin/GenerateVideoButtonCard";
import { Loader2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { InteractiveMap } from "@/components/admin/InteractiveMap";

function ManageBusinessPageComponent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const id = params.id as string;

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Read filter params from URL to construct the back link
  const placeFilter = searchParams.get('place');
  const searchFilter = searchParams.get('search');


  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        const profileDoc = await getDoc(doc(db, 'profiles', user.uid));
        if (profileDoc.exists()) {
            setUserProfile(profileDoc.data() as UserProfile);
        } else {
            toast({ title: "Profile not found", variant: "destructive" });
            router.push('/');
        }
      } else {
        toast({ title: "Authentication Required", variant: "destructive" });
        router.push('/');
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);
  
  useEffect(() => {
    if (!id || !currentUser) return;
    
    const fetchBusinessAndPlaces = async () => {
      setIsLoading(true);
      setError(null);
      try {
        // Fetch the business document and places in parallel
        const [businessDocSnap, placesSnapshot] = await Promise.all([
            getDoc(doc(db, "businesses", id)),
            getDocs(query(collection(db, "places"), orderBy("place")))
        ]);

        if (businessDocSnap.exists()) {
          const businessData = { id: businessDocSnap.id, ...businessDocSnap.data() } as Business;
          
          const profileDoc = await getDoc(doc(db, 'profiles', currentUser.uid));
          const profile = profileDoc.data() as UserProfile | undefined;

          if (profile?.role === 'superuser' || (profile?.role === 'admin' && businessData.ownerId === currentUser.uid)) {
            setBusiness(businessData);
          } else {
            setError("Access Denied: You do not have permission to edit this business.");
          }
        } else {
          setError("Business not found.");
        }

        // Set places regardless of business outcome
        setPlaces(placesSnapshot.docs.map(d => ({ id: d.id, ...d.data() } as Place)));

      } catch (err) {
        console.error("Error fetching business or places:", err);
        setError("Failed to load required data.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchBusinessAndPlaces();

  }, [id, currentUser]);

  const handleBusinessUpdated = () => {
    toast({ title: "Business Updated!", description: "Your changes have been saved successfully." });
    // No longer redirecting. User stays on the page.
  };
  
  const getDashboardPath = () => {
    if (userProfile?.role === 'superuser') {
        const backParams = new URLSearchParams();
        if (placeFilter) backParams.set('place', placeFilter);
        if (searchFilter) backParams.set('search', searchFilter);
        const queryString = backParams.toString();
        
        // The business could have been unclaimed, so we check its original state
        const originalClaimedStatus = business?.claimed;
        const base_path = originalClaimedStatus ? '/superuser/my-businesses' : '/superuser/manage-businesses';
        
        return queryString ? `${base_path}?${queryString}` : base_path;
    }
    return '/admin/dashboard';
  }

  // Updated loading check: Ensure userProfile, business, AND places are loaded
  if (isLoading || !userProfile) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading Business Details...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
          <Card className="max-w-md mx-auto">
            <CardHeader><CardTitle className="text-destructive flex items-center justify-center"><ShieldAlert className="h-6 w-6 mr-2"/>Error</CardTitle></CardHeader>
            <CardContent>
              <p>{error}</p>
              <Button onClick={() => router.push(getDashboardPath())} className="mt-4">Back to Dashboard</Button>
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
        <div className="mb-6">
            <Button variant="custom" size="sm" asChild>
                <Link href={getDashboardPath()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Business List
                </Link>
            </Button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
                <Card>
                    <CardHeader>
                    <CardTitle>Edit Business: {business?.name}</CardTitle>
                    <CardDescription>
                        Update the details for your business listing below. Alternatively, use the 'Fill/Edit with AI' button to populate the form using your voice
                    </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {business && places.length > 0 ? (
                            <EditBusinessForm 
                                business={business} 
                                onBusinessUpdated={handleBusinessUpdated}
                                places={places}
                                userProfile={userProfile}
                            />
                        ) : (
                            <div className="flex items-center justify-center py-10">
                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                <p className="ml-3 text-muted-foreground">Loading form...</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
             <div className="lg:col-span-1 space-y-8">
                {business && (
                    <>
                        <GenerateVideoButtonCard business={business} userProfile={userProfile} />
                        <InteractiveMap
                            key={business.contactInfo?.find(c => c.type === 'coordinates')?.value || business.placeName || ""}
                            onCoordinatesChange={() => {}}
                            initialCoordinates={business.contactInfo?.find(c => c.type === 'coordinates')?.value || places.find(p => p.place === business.placeName)?.coordinates}
                            isDisplayOnly={true}
                            pinColor={business.pinColor}
                        />
                    </>
                )}
            </div>
        </div>
      </main>
    </div>
  );
}

export default function SuspendedManageBusinessPage() {
    return (
        <Suspense fallback={<div>Loading Page...</div>}>
            <ManageBusinessPageComponent />
        </Suspense>
    )
}
