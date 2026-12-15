
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, onSnapshot, type Unsubscribe, orderBy, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Business } from '@/lib/types';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { PlusCircle, Edit, Loader2, ShieldAlert, MapPin, Mail, Phone, MessageSquare, Facebook, Globe, ArrowLeft } from 'lucide-react';

// Reusing from admin dashboard
const contactIconMap: { [key: string]: React.ElementType } = {
  email: Mail,
  phone: Phone,
  whatsapp: MessageSquare,
  facebook: Facebook,
  website: Globe,
  coordinates: MapPin,
};

function renderContactInfo(contact: { type: string, value: string }) {
    if (!contact || typeof contact.type !== 'string' || typeof contact.value !== 'string') return null; 
    const Icon = contactIconMap[contact.type.toLowerCase()] || Globe;
    let link = contact.value;
    if (contact.type === 'email') {
        link = `mailto:${contact.value}`;
    } else if (contact.type === 'phone') {
        link = `tel:${contact.value}`;
    } else if (contact.type === 'whatsapp') {
        link = `https://wa.me/${contact.value.replace(/[^0-9]/g, '')}`;
    } else if (contact.type === 'facebook' && !contact.value.startsWith('http')) {
        link = `https://facebook.com/${contact.value}`;
    } else if (contact.type === 'coordinates') {
        link = `https://www.google.com/maps/search/?api=1&query=${contact.value}`;
    } else if (!contact.value.startsWith('http')) {
        link = `https://${contact.value}`;
    }

    return (
        <div key={`${contact.type}-${contact.value}`} className="flex items-center text-muted-foreground">
            <Icon className="w-4 h-4 mr-2 flex-shrink-0" />
            <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline break-all">
                {contact.value}
            </a>
        </div>
    );
}

export default function MyBusinessesPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    
    let unsubscribers: Unsubscribe[] = [];

    const fetchProfileAndData = async () => {
      if (!isLoading) setIsLoading(true);

      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);

        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);

          if (profileData.role === 'superuser') {
            setError(null);
            
            const commonQueryErrorHandler = (err: Error, type: string) => {
              console.error(`[MyBusinessesPage] Error fetching ${type}:`, err);
              const fetchErrorMsg = err.message || `Failed to load ${type}.`;
              setError(fetchErrorMsg);
              toast({ title: `Error Loading ${type}`, description: fetchErrorMsg, variant: "destructive" });
            };
            
            // Listener for owned & claimed businesses
            const businessesQuery = query(collection(db, 'businesses'), where('ownerId', '==', currentUser.uid), where('claimed', '==', true), orderBy('name'));
            const unsubBusinesses = onSnapshot(businessesQuery, (snap) => setBusinesses(snap.docs.map(d => ({ id: d.id, ...d.data() } as Business))), (err) => commonQueryErrorHandler(err, 'My Businesses'));
            unsubscribers.push(unsubBusinesses);
            
          } else {
            setError('Access Denied. You do not have superuser privileges.');
            // Redirect non-superusers
            if (profileData.role === 'admin') {
                router.push('/admin/dashboard');
            } else {
                router.push('/');
            }
          }
        } else {
          setError('User profile not found.');
          router.push('/');
        }
      } catch (err) {
        console.error("Error fetching data:", err);
        const dashboardErrorMsg = err instanceof Error ? err.message : 'Failed to load data.';
        setError(dashboardErrorMsg);
        toast({ title: "Error", description: dashboardErrorMsg, variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfileAndData();

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [currentUser, router, toast]);


  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading My Businesses...</p>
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
            <CardHeader><CardTitle className="flex items-center justify-center text-destructive"><ShieldAlert className="h-8 w-8 mr-2" /> Error</CardTitle></CardHeader>
            <CardContent><p>{error}</p><Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button></CardContent>
          </Card>
        </div>
      </div>
    );
  }
  
  if (!userProfile || userProfile.role !== 'superuser') {
    return null; // Redirects handled in effects
  }

  return (
    <>
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8 space-y-12">
        <div className="mb-6">
            <Button variant="custom" size="sm" asChild>
                <Link href="/superuser/dashboard">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Dashboard
                </Link>
            </Button>
        </div>
        {/* My Businesses Section */}
        <section>
            <div className="flex items-center justify-between mb-6">
                <div><h1 className="text-3xl font-bold">My Claimed Businesses</h1><p className="text-muted-foreground">Manage your claimed business listings.</p></div>
                <Button asChild size="lg" variant="custom"><Link href="/admin/add-business?claimed=true"><PlusCircle className="mr-2 h-5 w-5" /> Add New Business</Link></Button>
            </div>
            {businesses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {businesses.map((business) => (
                        <Card key={business.id} className="shadow-lg overflow-hidden flex flex-col">
                            <div className="relative w-full h-48 bg-muted"><Image src={(business.imageUrls && business.imageUrls.length > 0 && business.imageUrls[0].startsWith('http')) ? business.imageUrls[0] : "https://placehold.co/600x400.png"} alt={business.name} fill style={{ objectFit: 'cover' }} data-ai-hint="business exterior" unoptimized={!!business.imageUrls?.[0]?.includes('firebasestorage.googleapis.com')} /></div>
                            <CardHeader><CardTitle>{business.name}</CardTitle><CardDescription className="capitalize pt-1">{business.type.join(', ')}</CardDescription></CardHeader>
                            <CardContent className="flex-grow space-y-3 text-sm">{business.contactInfo && business.contactInfo.length > 0 && (<div className="space-y-2 pt-2">{business.contactInfo.map((contact) => renderContactInfo(contact))}</div>)}</CardContent>
                             <CardFooter><Button className="w-full" variant="custom" asChild><Link href={`/admin/manage-business/${business.id}`}><Edit className="mr-2 h-4 w-4" /> Manage Business</Link></Button></CardFooter>
                        </Card>
                    ))}
                </div>
            ) : (<div className="text-center py-16 border-2 border-dashed rounded-lg"><p className="text-xl text-muted-foreground">No claimed businesses found for your account.</p></div>)}
        </section>
      </main>
    </div>
    </>
  );
}
