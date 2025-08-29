
"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { UserProfile } from '@/lib/types';
import { seedBusinessTypesToSystemVariables } from '@/scripts/seed-system-variables';
import { useToast } from '@/hooks/use-toast';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ShieldAlert } from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        const profileDoc = await getDoc(doc(db, 'profiles', currentUser.uid));
        if (profileDoc.exists()) {
          const profileData = profileDoc.data() as UserProfile;
          setUserProfile(profileData);
          if (profileData.role !== 'admin') {
            toast({ title: 'Access Denied', description: 'You must be an admin to view settings.', variant: 'destructive' });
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

  const handleRunSeed = async () => {
    setIsSeeding(true);
    toast({ title: 'Starting Seeder Script...', description: 'Please wait, this may take a moment.' });
    try {
      await seedBusinessTypesToSystemVariables();
      toast({ title: 'Success!', description: 'Business types have been seeded to system variables.', variant: 'default' });
    } catch (error) {
      console.error('Seeding script failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      toast({ title: 'Seeding Failed', description: errorMessage, variant: 'destructive' });
    } finally {
      setIsSeeding(false);
    }
  };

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
  
  if (userProfile.role !== 'admin') {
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
        <div className="max-w-2xl mx-auto">
            <h1 className="text-3xl font-bold mb-6">System Settings</h1>
            
            <Card>
                <CardHeader>
                    <CardTitle>Data Seeding Scripts</CardTitle>
                    <CardDescription>
                        Run one-time scripts to populate or update system data. Use with caution.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="font-semibold">Business Types to System Variables</h3>
                            <p className="text-sm text-muted-foreground">
                                Migrates data from the `businessTypes` collection to the `systemVariables` collection.
                            </p>
                        </div>
                        <Button onClick={handleRunSeed} disabled={isSeeding}>
                            {isSeeding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSeeding ? 'Running...' : 'Run Script'}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
      </main>
    </div>
  );
}
