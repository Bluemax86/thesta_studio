
"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, collection, query, where, onSnapshot, type Unsubscribe, deleteDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, Resort, UserProfile } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ShieldAlert, ArrowLeft, PlusCircle, Edit, Trash2, Home, BedDouble, Users, DollarSign } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { AddAccommodationDialog } from '@/components/admin/AddAccommodationDialog';
import { DeleteAccommodationDialog } from '@/components/admin/DeleteAccommodationDialog';
import { EditResortForm } from '@/components/admin/EditResortForm';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";


export default function ManageResortPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  
  const resortId = params.id as string;

  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [resort, setResort] = useState<Resort | null>(null);
  const [accommodations, setAccommodations] = useState<Accommodation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isAddAccommodationDialogOpen, setIsAddAccommodationDialogOpen] = useState(false);
  const [isDeleteAccommodationDialogOpen, setIsDeleteAccommodationDialogOpen] = useState(false);
  const [accommodationToDelete, setAccommodationToDelete] = useState<Accommodation | null>(null);
  const [isEditResortDialogOpen, setIsEditResortDialogOpen] = useState(false);


  // Auth and Profile fetching
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        const profileDocRef = doc(db, 'profiles', user.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profile = profileDocSnap.data() as UserProfile;
          setUserProfile(profile);
          if (profile.role !== 'admin') {
            setError("Access Denied.");
            router.push('/');
          }
        } else {
          setError("Profile not found.");
          router.push('/');
        }
      } else {
        router.push('/');
      }
    });
    return () => unsubscribeAuth();
  }, [router]);

  // Resort and Accommodations data fetching
  useEffect(() => {
    if (!currentUser || !userProfile || userProfile.role !== 'admin' || !resortId) {
      if (userProfile && userProfile.role !== 'admin') setIsLoading(false);
      return;
    }

    setIsLoading(true);
    let unsubscribeResort: Unsubscribe | undefined;
    let unsubscribeAccommodations: Unsubscribe | undefined;

    const fetchResortAndAccommodations = async () => {
        try {
            const resortDocRef = doc(db, 'resorts', resortId);
            unsubscribeResort = onSnapshot(resortDocRef, (docSnap) => {
                if (docSnap.exists() && docSnap.data().ownerId === currentUser.uid) {
                    setResort({ id: docSnap.id, ...docSnap.data() } as Resort);

                    const accommodationsColRef = collection(db, 'accommodations');
                    const q = query(accommodationsColRef, where('resortId', '==', resortId), where('ownerId', '==', currentUser.uid));
                    
                    unsubscribeAccommodations = onSnapshot(q, (querySnapshot) => {
                        const fetchedAccommodations = querySnapshot.docs.map(docSnap => ({
                        id: docSnap.id,
                        ...docSnap.data()
                        } as Accommodation));
                        setAccommodations(fetchedAccommodations);
                        setIsLoading(false);
                    }, (err) => {
                        console.error("Error fetching accommodations:", err);
                        setError("Failed to load accommodations.");
                        setIsLoading(false);
                    });
                } else {
                    setError("Resort not found or you don't have permission to access it.");
                    setIsLoading(false);
                }
            }, (err) => {
                console.error("Error fetching resort:", err);
                setError("Failed to load resort data.");
                setIsLoading(false);
            });
        } catch (err) {
            setError("Failed to set up data listeners.");
            setIsLoading(false);
        }
    };

    fetchResortAndAccommodations();

    return () => {
      if (unsubscribeResort) unsubscribeResort();
      if (unsubscribeAccommodations) unsubscribeAccommodations();
    };
  }, [currentUser, userProfile, resortId]);

  const handleOpenDeleteDialog = (accommodation: Accommodation) => {
    setAccommodationToDelete(accommodation);
    setIsDeleteAccommodationDialogOpen(true);
  };
  
  const handleConfirmDelete = async () => {
    if (!accommodationToDelete) return;
    try {
      await deleteDoc(doc(db, "accommodations", accommodationToDelete.id));
      toast({
        title: "Accommodation Deleted",
        description: `"${accommodationToDelete.name}" has been permanently deleted.`,
      });
      setAccommodationToDelete(null);
      setIsDeleteAccommodationDialogOpen(false);
    } catch (err) {
      toast({
        title: "Deletion Failed",
        description: "Could not delete the accommodation. Please try again.",
        variant: "destructive",
      });
      console.error("Error deleting accommodation:", err);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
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
              <Button onClick={() => router.push('/admin/dashboard')} className="mt-4">Back to Dashboard</Button>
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
          <div className="mb-6">
            <Link href="/admin/dashboard" passHref legacyBehavior>
              <Button variant="outline" size="sm"><ArrowLeft className="mr-2 h-4 w-4" />Back to Dashboard</Button>
            </Link>
          </div>
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-bold">Manage Accommodations</h1>
              <p className="text-muted-foreground">For resort: {resort?.name}</p>
            </div>
            <div className="flex gap-2">
                <Button size="lg" variant="outline" onClick={() => setIsEditResortDialogOpen(true)}>
                    <Edit className="mr-2 h-5 w-5" /> Edit Resort Details
                </Button>
                <Button size="lg" onClick={() => setIsAddAccommodationDialogOpen(true)}>
                    <PlusCircle className="mr-2 h-5 w-5" /> Add Accommodation
                </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[80px]">Image</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead><Home className="h-4 w-4 inline-block mr-1"/>Type</TableHead>
                    <TableHead><BedDouble className="h-4 w-4 inline-block mr-1"/>Beds</TableHead>
                    <TableHead><Users className="h-4 w-4 inline-block mr-1"/>Guests</TableHead>
                    <TableHead><DollarSign className="h-4 w-4 inline-block mr-1"/>Price/Night</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accommodations.length > 0 ? (
                    accommodations.map(acc => (
                      <TableRow key={acc.id}>
                        <TableCell>
                          <Image 
                            src={acc.thumbnailImage || "https://placehold.co/100x100.png"} 
                            alt={acc.name}
                            width={64}
                            height={64}
                            className="rounded-md object-cover"
                            unoptimized={!!acc.thumbnailImage?.includes('firebasestorage.googleapis.com')}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{acc.name}</TableCell>
                        <TableCell>{acc.type}</TableCell>
                        <TableCell>{acc.bedrooms}</TableCell>
                        <TableCell>{acc.maxGuests}</TableCell>
                        <TableCell>${acc.pricePerNight}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/admin/manage-accommodation/${acc.id}`)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleOpenDeleteDialog(acc)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center h-24">
                        No accommodations found for this resort.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </main>
      </div>

      {resortId && (
        <AddAccommodationDialog
          isOpen={isAddAccommodationDialogOpen}
          onOpenChange={setIsAddAccommodationDialogOpen}
          onAccommodationAdded={() => setIsAddAccommodationDialogOpen(false)}
          resortId={resortId}
        />
      )}
      
      {accommodationToDelete && (
          <DeleteAccommodationDialog 
            isOpen={isDeleteAccommodationDialogOpen}
            onOpenChange={setIsDeleteAccommodationDialogOpen}
            accommodationName={accommodationToDelete.name}
            onConfirmDelete={handleConfirmDelete}
          />
      )}

      {resort && currentUser && (
        <Dialog open={isEditResortDialogOpen} onOpenChange={setIsEditResortDialogOpen}>
            <DialogContent className="sm:max-w-[800px]">
                <DialogHeader>
                    <DialogTitle>Edit Resort Details</DialogTitle>
                    <DialogDescription>
                        Update the information for "{resort.name}".
                    </DialogDescription>
                </DialogHeader>
                <EditResortForm
                    currentUser={currentUser}
                    resortId={resort.id}
                    onResortUpdated={() => {
                        toast({ title: "Resort Updated", description: "The resort details have been saved." });
                        setIsEditResortDialogOpen(false);
                    }}
                />
            </DialogContent>
        </Dialog>
      )}

    </>
  );
}
