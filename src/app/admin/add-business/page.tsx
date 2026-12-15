
"use client";

import { AppHeader } from "@/components/layout/AppHeader";
import { AddBusinessForm } from "@/components/admin/AddBusinessForm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useState, Suspense } from "react";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { UserProfile } from "@/lib/types";
import { useRouter, useSearchParams } from "next/navigation";

function AddBusinessPageComponent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const claimedQueryParam = searchParams.get('claimed');

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Determine the claimed status from the URL, defaulting to false if not specified
  const isClaimed = claimedQueryParam === 'true';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const profileDoc = await getDoc(doc(db, "profiles", user.uid));
        if (profileDoc.exists()) {
          const profile = profileDoc.data() as UserProfile;
          setUserProfile(profile);
          // Security check: Only admins or superusers can access this page
          if (!['admin', 'superuser'].includes(profile.role)) {
            router.push("/");
          }
        } else {
          router.push("/"); // Profile not found
        }
      } else {
        router.push("/"); // Not logged in
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [router]);

  const getDashboardPath = () => {
    if (isLoading) return "#";
    if (userProfile?.role === "superuser") {
      // The button should lead back to the correct list view.
      // If adding a claimed business, go to my-businesses.
      // If adding an unclaimed one, go to manage-businesses.
      return isClaimed ? "/superuser/my-businesses" : "/superuser/manage-businesses";
    }
    return "/admin/dashboard";
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="mb-6">
          {isLoading ? (
            <Button variant="custom" size="sm" disabled>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading...
            </Button>
          ) : (
            <Button variant="custom" size="sm" asChild>
              <Link href={getDashboardPath()}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Link>
            </Button>
          )}
        </div>
        
        <Card>
          <CardHeader>
            <CardTitle>Add New Business</CardTitle>
            <CardDescription>
              Fill in the details below to create a new business listing. Alternatively, use the 'Fill with AI' button to populate the form using your voice. Use the map to set the exact location.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AddBusinessForm isClaimed={isClaimed} />
          </CardContent>
        </Card>

      </main>
    </div>
  );
}

// Wrap the component in Suspense to handle useSearchParams
export default function AddBusinessPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <AddBusinessPageComponent />
        </Suspense>
    );
}
