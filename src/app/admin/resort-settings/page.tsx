
"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ShieldAlert } from 'lucide-react';

export default function ResortSettingsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsLoading(true);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        router.push('/'); // Redirect if not logged in
      }
      // isLoading will be handled by the profile fetching effect
    });
    return () => unsubscribeAuth();
  }, [router]);

  useEffect(() => {
    if (!currentUser) {
      if (!auth.currentUser) setIsLoading(false); // Only set loading false if initial auth check also confirms no user
      return;
    }

    // If currentUser exists, we must be past initial auth check, start loading profile
    setIsLoading(true); 
    const fetchUserProfile = async () => {
      try {
        const profileDocRef = doc(db, 'profiles', currentUser.uid);
        const profileDocSnap = await getDoc(profileDocRef);
        if (profileDocSnap.exists()) {
          const profileData = profileDocSnap.data() as UserProfile;
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            setError("Access Denied: You do not have permission to view this page.");
            router.push('/');
          }
        } else {
          setError("User profile not found.");
          router.push('/');
        }
      } catch (err) {
        console.error("Error fetching user profile for resort settings:", err);
        const message = err instanceof Error ? err.message : "Failed to load profile data.";
        setError(message);
        router.push('/'); // Redirect on error
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserProfile();
  }, [currentUser, router]);

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="ml-4 text-lg">Loading Resort Settings...</p>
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
     // This case should ideally be caught by the error state or redirect above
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
              <p>You do not have administrative privileges to access this page.</p>
              <Button onClick={() => router.push('/')} className="mt-6">Go to Homepage</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Main content for admin users
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl">Resort Settings</CardTitle>
            <CardDescription>Manage general information about your resort.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Resort management form and details will be displayed here.
              This page is for {userProfile.fullName} (Admin).
            </p>
            {/* TODO: Add form to create/edit resort details */}
            {/* TODO: Fetch and display existing resort details if any */}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
