
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, onSnapshot, type Unsubscribe, orderBy, doc, getDoc } from 'firebase/firestore';
import Image from 'next/image';
import Link from 'next/link';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Resort, Business } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Loader2, ShieldAlert, Building, MapPin, Clock, Mail, Phone, MessageSquare, Facebook, Globe } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { useToast } from "@/hooks/use-toast";
import { AddResortDialog } from '@/components/admin/AddResortDialog';
import { AddBusinessDialog } from '@/components/admin/AddBusinessDialog';

const contactIconMap: { [key: string]: React.ElementType } = {
  email: Mail,
  phone: Phone,
  whatsapp: MessageSquare,
  facebook: Facebook,
  website: Globe,
  coordinates: MapPin,
};

function renderContactInfo(contact: { type: string, value: string }) {
    // Defensive check to prevent crash if contact data is malformed
    if (!contact || typeof contact.type !== 'string' || typeof contact.value !== 'string') {
        return null; 
    }

    const Icon = contactIconMap[contact.type.toLowerCase()] || Globe;
    let link = contact.value;
    if (contact.type === 'email') link = `mailto:${contact.value}`;
    else if (contact.type === 'phone' || contact.type === 'whatsapp') link = `tel:${contact.value}`;
    else if (contact.type === 'facebook' && !contact.value.startsWith('http')) link = `https://facebook.com/${contact.value}`;
    else if (contact.type === 'coordinates') link = `https://www.google.com/maps/search/?api=1&query=${contact.value}`;
    else if (!contact.value.startsWith('http')) link = `https://${contact.value}`;


    return (
        <div key={contact.type} className="flex items-center text-muted-foreground">
            <Icon className="w-4 h-4 mr-2 flex-shrink-0" />
            <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline break-all">
                {contact.value}
            </a>
        </div>
    );
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [resorts, setResorts] = useState<Resort[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddResortDialogOpen, setIsAddResortDialogOpen] = useState(false);
  const [isAddBusinessDialogOpen, setIsAddBusinessDialogOpen] = useState(false);

  // Auth state listener
  useEffect(() => {
    setIsLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setIsLoading(false);
        router.push('/');
      }
    });
    return () => unsubscribeAuth();
  }, [router]);

  // Profile and Data fetching listener
  useEffect(() => {
    if (!currentUser) {
      if (isLoading && !auth.currentUser) setIsLoading(false);
      return;
    }
    
    let unsubscribeResorts: Unsubscribe | undefined;
    let unsubscribeBusinesses: Unsubscribe | undefined;

    const fetchProfileAndData = async () => {
      if (!isLoading) setIsLoading(true);

      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);

        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);

          if (profileData.role === 'admin') {
            setError(null);
            
            // Set up real-time listener for resorts
            const resortsColRef = collection(db, 'resorts');
            const resortsQuery = query(resortsColRef, where('ownerId', '==', currentUser.uid), orderBy('name'));
            
            unsubscribeResorts = onSnapshot(resortsQuery, (querySnapshot) => {
              const fetchedResorts = querySnapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data()
              } as Resort));
              setResorts(fetchedResorts);
              setError(null);
            }, (err) => {
              console.error('[AdminDashboard] Error fetching resorts with onSnapshot:', err);
              const fetchErrorMsg = err instanceof Error ? err.message : 'Failed to load resorts.';
              setError(fetchErrorMsg);
              toast({ title: "Error Loading Resorts", description: fetchErrorMsg, variant: "destructive" });
            });

            // Set up real-time listener for businesses
            const businessesColRef = collection(db, 'businesses');
            const businessesQuery = query(businessesColRef, where('ownerId', '==', currentUser.uid), orderBy('name'));

            unsubscribeBusinesses = onSnapshot(businessesQuery, (querySnapshot) => {
              const fetchedBusinesses = querySnapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data()
              } as Business));
              setBusinesses(fetchedBusinesses);
            }, (err) => {
               console.error('[AdminDashboard] Error fetching businesses with onSnapshot:', err);
               const fetchErrorMsg = err instanceof Error ? err.message : 'Failed to load businesses.';
               // Optionally add a toast for business loading errors too
               toast({ title: "Error Loading Businesses", description: fetchErrorMsg, variant: "destructive" });
            });


          } else {
            setError('Access Denied. You do not have admin privileges.');
            router.push('/');
          }
        } else {
          setError('User profile not found.');
          router.push('/');
        }
      } catch (err) {
        console.error("Error fetching admin dashboard data:", err);
        const dashboardErrorMsg = err instanceof Error ? err.message : 'Failed to load dashboard data.';
        setError(dashboardErrorMsg);
        toast({ title: "Error", description: dashboardErrorMsg, variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfileAndData();

    return () => {
      if (unsubscribeResorts) unsubscribeResorts();
      if (unsubscribeBusinesses) unsubscribeBusinesses();
    };
  }, [currentUser, router, toast]);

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
              <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!userProfile || userProfile.role !== 'admin') {
    return (
         <div className="flex flex-col min-h-screen">
            <AppHeader />
            <div className="flex-grow container mx-auto px-4 py-8 text-center">
              <Card className="max-w-md mx-auto shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center justify-center text-destructive">
                    <ShieldAlert className="h-8 w-8 mr-2" /> Access Denied
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p>You do not have permission to view this page. Ensure you are logged in with an admin account.</p>
                  <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
                </CardContent>
              </Card>
            </div>
      </div>
    );
  }

  return (
    <>
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        {/* Resorts Section */}
        <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold">Resort Dashboard</h1>
              <p className="text-muted-foreground">Manage your resorts and their accommodations.</p>
            </div>
            <Button onClick={() => setIsAddResortDialogOpen(true)} size="lg">
              <PlusCircle className="mr-2 h-5 w-5" /> Add New Resort
            </Button>
        </div>
        
        {resorts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {resorts.map((resort) => (
              <Card key={resort.id} className="shadow-lg overflow-hidden flex flex-col">
                <div className="relative w-full h-48 bg-muted">
                    <Image
                      src={resort.bannerImageUrl || "https://placehold.co/600x400.png"}
                      alt={resort.name || "Resort banner"}
                      fill
                      style={{ objectFit: 'cover' }}
                      data-ai-hint="resort landscape aerial"
                      unoptimized={!!resort.bannerImageUrl?.includes('firebasestorage.googleapis.com')}
                    />
                </div>
                <CardHeader className="flex flex-row items-start gap-4">
                    {resort.logoUrl && (
                        <div className="relative w-16 h-16 rounded-md overflow-hidden flex-shrink-0 bg-white border-2 border-white/50 shadow-lg -mt-12 ml-2">
                            <Image
                            src={resort.logoUrl}
                            alt={`${resort.name} logo`}
                            fill
                            style={{ objectFit: 'contain' }}
                            unoptimized={!!resort.logoUrl?.includes('firebasestorage.googleapis.com')}
                            />
                        </div>
                    )}
                    <div className="flex-grow">
                        <CardTitle className="text-xl">{resort.name}</CardTitle>
                        <CardDescription>{resort.tagline}</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="flex-grow">
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <Building className="w-4 h-4" />
                    <span>{resort.numberOfUnits} Accommodations</span>
                  </div>
                </CardContent>
                <CardFooter>
                    <Link href={`/admin/manage-resort/${resort.id}`} passHref legacyBehavior>
                        <Button className="w-full">
                            <Edit className="mr-2 h-4 w-4" /> Manage Accommodations
                        </Button>
                    </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 border-2 border-dashed rounded-lg mb-12">
            <p className="text-xl text-muted-foreground">No resorts found for your account.</p>
            <p className="text-sm text-muted-foreground mt-2">Click "Add New Resort" to get started.</p>
             <Button onClick={() => setIsAddResortDialogOpen(true)} className="mt-6">
              <PlusCircle className="mr-2 h-5 w-5" /> Add Your First Resort
            </Button>
          </div>
        )}

        {/* Businesses Section */}
        <div className="border-t pt-8 mt-8">
            <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-3xl font-bold">My Businesses</h2>
                  <p className="text-muted-foreground">Manage your other business listings.</p>
                </div>
                <Button onClick={() => setIsAddBusinessDialogOpen(true)} size="lg" variant="secondary">
                  <PlusCircle className="mr-2 h-5 w-5" /> Add New Business
                </Button>
            </div>
            
            {businesses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {businesses.map((business) => (
                        <Card key={business.id} className="shadow-lg overflow-hidden flex flex-col">
                            <div className="relative w-full h-48 bg-muted">
                                <Image
                                  src={(business.imageUrls && business.imageUrls.length > 0 && business.imageUrls[0].startsWith('http')) ? business.imageUrls[0] : "https://placehold.co/600x400.png"}
                                  alt={business.name}
                                  fill
                                  style={{ objectFit: 'cover' }}
                                  data-ai-hint="business exterior"
                                  unoptimized={!!business.imageUrls?.[0]?.includes('firebasestorage.googleapis.com')}
                                />
                            </div>
                            <CardHeader>
                                <CardTitle>{business.name}</CardTitle>
                                <CardDescription className="capitalize pt-1">{business.type.join(', ')}</CardDescription>
                            </CardHeader>
                            <CardContent className="flex-grow space-y-3 text-sm">
                                <div className="flex items-center text-muted-foreground">
                                    <MapPin className="w-4 h-4 mr-2 flex-shrink-0" />
                                    <span>{business.place}</span>
                                    {business.hoursOfOperation && (
                                        <>
                                            <span className="mx-2">|</span>
                                            <Clock className="w-4 h-4 mr-2 flex-shrink-0" />
                                            <span>{business.hoursOfOperation.join(' - ')}</span>
                                        </>
                                    )}
                                </div>
                                <p className="text-muted-foreground line-clamp-3 pt-1">{business.description}</p>
                                {business.contactInfo && business.contactInfo.length > 0 && (
                                    <div className="space-y-2 pt-2">
                                        {business.contactInfo.map(contact => renderContactInfo(contact))}
                                    </div>
                                )}
                            </CardContent>
                             <CardFooter>
                                <Button className="w-full" variant="outline">
                                    <Edit className="mr-2 h-4 w-4" /> Manage Business
                                </Button>
                            </CardFooter>
                        </Card>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 border-2 border-dashed rounded-lg">
                    <p className="text-xl text-muted-foreground">No businesses found for your account.</p>
                    <p className="text-sm text-muted-foreground mt-2">Click "Add New Business" to get started.</p>
                    <Button onClick={() => setIsAddBusinessDialogOpen(true)} className="mt-6" variant="secondary">
                        <PlusCircle className="mr-2 h-5 w-5" /> Add Your First Business
                    </Button>
                </div>
            )}
        </div>
      </main>
    </div>
    <AddResortDialog
      isOpen={isAddResortDialogOpen}
      onOpenChange={setIsAddResortDialogOpen}
      onResortAdded={() => {
        setIsAddResortDialogOpen(false);
        toast({ title: "Resort Added!", description: "Your new resort is now ready to be managed." });
      }}
      currentUser={currentUser}
    />
    <AddBusinessDialog
      isOpen={isAddBusinessDialogOpen}
      onOpenChange={setIsAddBusinessDialogOpen}
      onBusinessAdded={() => {
        setIsAddBusinessDialogOpen(false);
        toast({ title: "Business Added!", description: "Your new business listing is now live." });
      }}
      currentUser={currentUser}
    />
    </>
  );
}
