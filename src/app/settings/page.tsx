
"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import { useToast } from "@/hooks/use-toast";

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ShieldAlert } from 'lucide-react';
import { BusinessTypeManager } from '@/components/superuser/BusinessTypeManager';

export default function SettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        const profileDoc = await getDoc(doc(db, 'profiles', currentUser.uid));
        if (profileDoc.exists()) {
          const profileData = profileDoc.data() as UserProfile;
          setUserProfile(profileData);
          if (profileData.role !== 'superuser') {
            toast({ title: 'Access Denied', description: 'You must be a superuser to view settings.', variant: 'destructive' });
            router.push('/');
          }
        } else {
           toast({ title: 'Profile Not Found', variant: 'destructive' });
           router.push('/');
        }
      } else {
        router.push('/');
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [router, toast]);


  if (isLoading || !userProfile) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      </div>
    );
  }
  
  if (userProfile.role !== 'superuser') {
     return (
       <div className="flex flex-col min-h-screen">
        <AppHeader />
        <div className="flex-grow container mx-auto px-4 py-8 text-center">
          <Card className="max-w-md mx-auto">
            <CardHeader><CardTitle className="text-destructive flex items-center justify-center"><ShieldAlert className="h-6 w-6 mr-2"/>Access Denied</CardTitle></CardHeader>
            <CardContent>
              <p>You do not have permission to view this page.</p>
              <Button onClick={() => router.push('/')} className="mt-4">Back to Homepage</Button>
            </CardContent>
          </Card>
        </div>
      </div>
     )
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
            <h1 className="text-3xl font-bold">System Settings</h1>
            
            <BusinessTypeManager />

        </div>
      </main>
    </div>
  );
}
