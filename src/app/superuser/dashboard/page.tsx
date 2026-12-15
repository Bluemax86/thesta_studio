
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, ShieldAlert, UserCog, Building, Users } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { SystemAnalytics } from '@/components/superuser/SystemAnalytics';
import { BusinessClickAnalytics } from '@/components/superuser/BusinessClickAnalytics';

export default function SuperuserDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists()) {
            const profile = profileDocSnap.data() as UserProfile;
            setUserProfile(profile);
            if (profile.role !== 'superuser') {
              setError("Access Denied: You do not have superuser privileges.");
              router.push('/');
            }
          } else {
            setError("User profile not found.");
            router.push('/');
          }
        } catch (err) {
          const fetchError = err instanceof Error ? err.message : "Failed to load user profile.";
          setError(fetchError);
          toast({ title: "Error", description: fetchError, variant: "destructive" });
        } finally {
          setIsLoading(false);
        }
      } else {
        router.push('/');
        setIsLoading(false);
      }
    });
    return () => unsubscribeAuth();
  }, [router, toast]);


  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading Superuser Dashboard...</p>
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
    return (
         <div className="flex flex-col min-h-screen">
            <AppHeader />
            <div className="flex-grow container mx-auto px-4 py-8 text-center">
              <Card className="max-w-md mx-auto shadow-lg">
                <CardHeader><CardTitle className="flex items-center justify-center text-destructive"><ShieldAlert className="h-8 w-8 mr-2" /> Access Denied</CardTitle></CardHeader>
                <CardContent><p>You do not have permission to view this page.</p><Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button></CardContent>
              </Card>
            </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="text-center mb-10">
            <h1 className="text-4xl font-bold tracking-tight">Superuser Dashboard</h1>
            <p className="mt-2 text-lg text-muted-foreground">Global system management and analytics.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto mb-12">
            <Card className="hover:shadow-lg transition-shadow flex flex-col">
                <CardHeader className="flex-grow">
                    <CardTitle className="flex items-center text-2xl">
                        <Building className="mr-3 h-7 w-7 text-primary" />
                        Manage My Businesses
                    </CardTitle>
                    <CardDescription>
                        View and manage your own claimed businesses and add new listings.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild className="w-full" size="lg">
                        <Link href="/superuser/my-businesses">My Businesses</Link>
                    </Button>
                </CardContent>
            </Card>
            <Card className="hover:shadow-lg transition-shadow flex flex-col">
                <CardHeader className="flex-grow">
                    <CardTitle className="flex items-center text-2xl">
                       <UserCog className="mr-3 h-7 w-7 text-accent" />
                        Manage Other Businesses
                    </CardTitle>
                    <CardDescription>
                        View all unclaimed businesses and assign them to registered admin users.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <Button asChild className="w-full" size="lg" variant="secondary">
                        <Link href="/superuser/manage-businesses">Business Management</Link>
                    </Button>
                </CardContent>
            </Card>
             <Card className="hover:shadow-lg transition-shadow flex flex-col">
                <CardHeader className="flex-grow">
                    <CardTitle className="flex items-center text-2xl">
                       <Users className="mr-3 h-7 w-7 text-green-500" />
                        Manage Users
                    </CardTitle>
                    <CardDescription>
                        Verify new business owners and view all registered admin users.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <Button asChild className="w-full" size="lg" variant="custom">
                        <Link href="/superuser/manage-users">User Management</Link>
                    </Button>
                </CardContent>
            </Card>
        </div>

        <SystemAnalytics />
        <BusinessClickAnalytics />

      </main>
    </div>
  );
}
