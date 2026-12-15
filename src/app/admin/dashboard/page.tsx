
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, onSnapshot, type Unsubscribe, orderBy, doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import Image from 'next/image';
import Link from 'next/link';
import { auth, db } from '@/lib/firebase';
import type { UserProfile, Business, HoursOfOperation } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Loader2, ShieldAlert, MapPin, Clock, Mail, Phone, MessageSquare, Facebook, Globe, Link2, Hourglass, Unlink, Trash2 } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { useToast } from "@/hooks/use-toast";
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';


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

function formatHours(hours?: HoursOfOperation): string {
    if (!hours) return 'Not available';

    switch (hours.mode) {
        case 'appointment': return 'By Appointment Only';
        case 'open_door': return 'Open if door is open';
        case 'variable': return 'Variable Hours';
        case 'closed': return 'Closed';
        case 'daily': {
            const enabledDays = Object.entries(hours.days).filter(([, day]) => day.enabled);
            if (enabledDays.length === 0) return 'Closed';

            const firstEnabledDay = enabledDays[0][1];

            const formatTime = (time: string) => {
                const [h, m] = time.split(':');
                const date = new Date();
                date.setHours(parseInt(h, 10), parseInt(m, 10));
                return format(date, 'h:mm a');
            };
            
            return `${formatTime(firstEnabledDay.start)} - ${formatTime(firstEnabledDay.end)}`;
        }
        default: return 'Not available';
    }
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogContent, setDialogContent] = useState<{ title: string; description: string; onConfirm: () => void; confirmText: string; isDestructive: boolean, businessName?: string } | null>(null);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");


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
      if (unsubscribeBusinesses) unsubscribeBusinesses();
    };
  }, [currentUser, router, toast]);

    const handleUnclaim = (business: Business) => {
        setDialogContent({
        title: `Unclaim "${business.name}"?`,
        description: "This will return the business to the unassigned pool, and you will lose ownership. Are you sure?",
        onConfirm: async () => {
            setIsProcessing(business.id);
            try {
                const functions = getFunctions();
                const unclaimBusinessFn = httpsCallable(functions, 'unclaimBusiness');
                await unclaimBusinessFn({ businessId: business.id });
                toast({ title: "Business Unclaimed", description: `"${business.name}" is now unassigned.` });
            } catch (err) {
                const errorMsg = err instanceof Error ? err.message : "An unknown error occurred.";
                toast({ title: "Unclaim Failed", description: errorMsg, variant: "destructive" });
            } finally {
                setIsProcessing(null);
            }
        },
        confirmText: "Unclaim",
        isDestructive: false,
        });
        setDialogOpen(true);
    };

    const handleDelete = (business: Business) => {
        setDeleteConfirmationText("");
        setDialogContent({
        title: `Delete "${business.name}"?`,
        description: "This action cannot be undone. This will permanently delete the business and all associated images from storage.",
        onConfirm: async () => {
            setIsProcessing(business.id);
            try {
                const functions = getFunctions();
                const deleteBusinessFn = httpsCallable(functions, 'deleteBusiness');
                await deleteBusinessFn({ businessId: business.id });
                toast({ title: "Business Deleted", description: `"${business.name}" has been permanently removed.` });
            } catch (err) {
                const errorMsg = err instanceof Error ? err.message : "An unknown error occurred.";
                toast({ title: "Delete Failed", description: errorMsg, variant: "destructive" });
            } finally {
                setIsProcessing(null);
            }
        },
        confirmText: "Delete Permanently",
        isDestructive: true,
        businessName: business.name,
        });
        setDialogOpen(true);
    };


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
        {/* Businesses Section */}
        <div>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4">
                <div>
                  <h1 className="text-3xl font-bold">My Businesses</h1>
                  <p className="text-muted-foreground">Manage your business listings.</p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full md:w-auto">
                    {userProfile?.verified ? (
                        <Button asChild size="lg" variant="default">
                          <Link href="/admin/claim-business">
                            <Link2 className="mr-2 h-5 w-5" /> Claim a Business
                          </Link>
                        </Button>
                    ) : (
                        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground bg-muted px-4 py-2 rounded-md">
                           <Hourglass className="h-4 w-4" />
                           <span>Your account is pending verification.</span>
                        </div>
                    )}
                    <Button asChild size="lg" variant="custom" className="w-full sm:w-auto">
                      <Link href="/admin/add-business">
                        <PlusCircle className="mr-2 h-5 w-5" /> Add New Business
                      </Link>
                    </Button>
                </div>
            </div>
            
            {businesses.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {businesses.map((business) => (
                        <Card key={business.id} className="shadow-lg overflow-hidden flex flex-col">
                           <div className="relative">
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
                           </div>
                            <CardHeader>
                                <CardTitle>{business.name}</CardTitle>
                                <CardDescription className="capitalize pt-1">{business.type.join(', ')}</CardDescription>
                            </CardHeader>
                            <CardContent className="flex-grow space-y-3 text-sm">
                                <div className="flex items-center text-muted-foreground">
                                    <MapPin className="w-4 h-4 mr-2 flex-shrink-0" />
                                    <span>{business.placeName}</span>
                                    {business.hoursOfOperation && (
                                        <>
                                            <span className="mx-2">|</span>
                                            <Clock className="w-4 h-4 mr-2 flex-shrink-0" />
                                            <span>{formatHours(business.hoursOfOperation)}</span>
                                        </>
                                    )}
                                </div>
                                <p className="text-muted-foreground line-clamp-3 pt-1">{business.description}</p>
                                {business.contactInfo && business.contactInfo.length > 0 && (
                                    <div className="space-y-2 pt-2">
                                        {business.contactInfo.map((contact) => renderContactInfo(contact))}
                                    </div>
                                )}
                            </CardContent>
                             <CardFooter className="flex flex-col sm:flex-row items-center gap-2">
                                <Button className="w-full" asChild>
                                    <Link href={`/admin/manage-business/${business.id}`}>
                                        <Edit className="mr-2 h-4 w-4" /> Manage
                                    </Link>
                                </Button>
                                <Button className="w-full" variant="custom" onClick={() => handleUnclaim(business)} disabled={isProcessing === business.id}>
                                    {isProcessing === business.id ? <Loader2 className="animate-spin"/> : <Unlink />}
                                </Button>
                                <Button className="w-full" variant="destructive" onClick={() => handleDelete(business)} disabled={isProcessing === business.id}>
                                    {isProcessing === business.id ? <Loader2 className="animate-spin"/> : <Trash2 />}
                                </Button>
                            </CardFooter>
                        </Card>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 border-2 border-dashed rounded-lg">
                    <p className="text-xl text-muted-foreground">No businesses found for your account.</p>
                    <p className="text-sm text-muted-foreground mt-2">Click "Add New Business" or "Claim a Business" to get started.</p>
                </div>
            )}
        </div>
      </main>
    </div>
     {dialogContent && (
      <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dialogContent.title}</AlertDialogTitle>
            <AlertDialogDescription>
                {dialogContent.description}
                {dialogContent.isDestructive && (
                     <>
                        <br />
                        To confirm, please type "<strong>delete</strong>" in the box below.
                     </>
                )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogContent.isDestructive && (
            <div className="py-2">
                <Label htmlFor="delete-confirmation-input" className="sr-only">
                    Type "delete" to confirm
                </Label>
                <Input
                    id="delete-confirmation-input"
                    value={deleteConfirmationText}
                    onChange={(e) => setDeleteConfirmationText(e.target.value)}
                    placeholder='Type "delete" here'
                    className="mt-1"
                    autoFocus
                />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDialogOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={dialogContent.onConfirm}
              disabled={dialogContent.isDestructive && deleteConfirmationText.toLowerCase() !== 'delete'}
              className={cn(
                buttonVariants({ variant: dialogContent.isDestructive ? 'destructive' : 'default' }),
                dialogContent.isDestructive && deleteConfirmationText.toLowerCase() !== 'delete' && "bg-destructive/50 cursor-not-allowed"
              )}
            >
              {dialogContent.confirmText}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )}
    </>
  );
}
