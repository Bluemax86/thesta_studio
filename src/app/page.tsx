
"use client";

import { useState, useEffect } from "react";
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, UserProfile } from "@/lib/types";
import { type ParseAccommodationRequestOutput as ParsedRequest } from "@/ai/flows/parse-accommodation-request";
import { AppHeader } from "@/components/layout/AppHeader";
import { ChatbotInterface } from "@/components/booking/ChatbotInterface";
import { AccommodationListings } from "@/components/booking/AccommodationListings";
import { AccommodationDetailsPanel } from "@/components/booking/AccommodationDetailsPanel";
import { Sheet, SheetContent, SheetOverlay, SheetPortal } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { findAccommodations } from "@/ai/flows/find-accommodations-flow";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true); 
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const [selectedAccommodation, setSelectedAccommodation] = useState<Accommodation | null>(null);
  const [searchResults, setSearchResults] = useState<Accommodation[]>([]);
  const [isLoadingAiParse, setIsLoadingAiParse] = useState(false);
  const [parsedRequest, setParsedRequest] = useState<ParsedRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMobile = useIsMobile();
  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists()) {
            const userProfile = profileDocSnap.data() as UserProfile;
            if (userProfile.role === 'admin') {
              router.replace('/admin/dashboard');
              return; 
            }
          }
        } catch (profileError) {
          console.error("Error fetching user profile for admin redirect:", profileError);
        }
      }
      setCheckingAuth(false);
    });

    return () => unsubscribe();
  }, [router]);

  const handleSearch = async (query: string) => {
    setIsLoadingAiParse(true);
    setError(null);
    // Keep parsedRequest from previous searches if it's an empty query (initial load)
    // or reset if it's a new user query
    if (query) { 
        setParsedRequest(null);
    }
    // Don't clear searchResults immediately for initial load, let new results replace them
    // setSearchResults([]); 

    try {
      const result = await findAccommodations({ query });
      
      // Only update parsedRequest if the query was not empty (i.e., user initiated search)
      // or if the flow returns a non-null parsedRequest for an empty query.
      if (query || result.parsedRequest) {
          setParsedRequest(result.parsedRequest);
      }
      setSearchResults(result.accommodations);

      if (result.accommodations.length > 0 && query) { // Only toast for user searches
        toast({
          title: "Search Processed",
          description: `Found ${result.accommodations.length} accommodations. ${result.parsedRequest ? 'Parameters interpreted.' : ''}`,
        });
      } else if (query && result.accommodations.length === 0) { // Only toast no results for user searches
         toast({
          title: "No Results",
          description: "No accommodations found matching your criteria. Try a different search.",
          variant: "default",
        });
      }
      
    } catch (err) {
      console.error("Error finding accommodations:", err);
      setError("Sorry, I couldn't process your request. Please try phrasing it differently or check the console for details.");
      if (query) { // Only toast error for user-initiated searches
        toast({
            title: "Search Error",
            description: "Could not process your search query.",
            variant: "destructive",
        });
      }
      setSearchResults([]); // Clear results on error
    } finally {
      setIsLoadingAiParse(false);
      if (!query) { // If it was an initial load (empty query)
        setInitialLoadDone(true);
      }
    }
  };
  
  // Effect for initial data load
  useEffect(() => {
    if (!checkingAuth && !initialLoadDone) {
      // Only call if auth check is done and initial load hasn't happened
      // And user is not an admin (admin would have been redirected)
      const currentUser = auth.currentUser;
      if (currentUser) {
        // If user is logged in, check their role again quickly before fetching,
        // although the main redirect effect should handle admins.
        // This is a soft check to prevent flashing content if redirect is slow.
        getDoc(doc(db, 'profiles', currentUser.uid)).then(profileSnap => {
          if (!profileSnap.exists() || (profileSnap.data() as UserProfile).role !== 'admin') {
            handleSearch(""); // Pass empty query for initial load
          }
        }).catch(() => {
          handleSearch(""); // Proceed with initial load if profile check fails here
        });
      } else {
        // No user logged in, proceed with initial load
        handleSearch("");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAuth, initialLoadDone]); // Removed handleSearch from deps

  const handleSelectAccommodation = (accommodation: Accommodation) => {
    setSelectedAccommodation(accommodation);
  };

  const handleCloseDetails = () => {
    setSelectedAccommodation(null);
  };

  useEffect(() => {
    if (!isMobile && selectedAccommodation && document.querySelector('[data-radix-dialog-default-open="true"]')) {
      // This is a bit of a hack to ensure sheet closes if viewport changes.
    }
  }, [isMobile, selectedAccommodation]);

  if (checkingAuth) {
    return (
      <div className="flex flex-col min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg">Loading...</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col min-h-screen bg-background">
        <AppHeader />
        <div className="sticky top-16 z-30 bg-background/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="container mx-auto px-4 py-4">
            <ChatbotInterface onSearch={handleSearch} isLoading={isLoadingAiParse && !!parsedRequest} />
          </div>
        </div>

        <main className="flex-grow container mx-auto px-4 py-8">
          {(error || (parsedRequest && Object.keys(parsedRequest).length > 0 && Object.values(parsedRequest).some(v => v !== undefined))) && (
            <Card className="mb-6 shadow-md">
              <CardContent className="p-4">
                {error && (
                   <Alert variant="destructive">
                     <AlertCircle className="h-4 w-4" />
                     <AlertTitle>Search Error</AlertTitle>
                     <AlertDescription>{error}</AlertDescription>
                   </Alert>
                )}
                {parsedRequest && !error && Object.keys(parsedRequest).some(k => parsedRequest[k as keyof ParsedRequest] !== undefined) && (
                  <div>
                    <h3 className="font-semibold mb-2 text-lg text-primary-foreground">Interpreted Search Parameters:</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-1 text-sm">
                      {Object.entries(parsedRequest).map(([key, value]) => 
                        value !== undefined && (
                          <li key={key}>
                            <span className="capitalize font-medium">{key.replace(/([A-Z])/g, ' $1')}:</span> {String(value)}
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <div className="flex flex-col md:flex-row gap-6">
            <div className={selectedAccommodation && !isMobile ? "w-full md:w-3/5 lg:w-2/3 transition-all duration-300 ease-in-out" : "w-full transition-all duration-300 ease-in-out"}>
              <AccommodationListings
                accommodations={searchResults}
                onSelectAccommodation={handleSelectAccommodation}
                selectedAccommodationId={selectedAccommodation?.id}
                isLoading={isLoadingAiParse && !initialLoadDone} // Show skeletons only during very first load
              />
            </div>

            {selectedAccommodation && !isMobile && (
              <div className="hidden md:block md:w-2/5 lg:w-1/3 sticky top-32 h-[calc(100vh-8rem-env(safe-area-inset-bottom))] self-start">
                <AccommodationDetailsPanel
                  accommodation={selectedAccommodation}
                  onClose={handleCloseDetails}
                />
              </div>
            )}
          </div>
        </main>

        {selectedAccommodation && isMobile && (
          <Sheet open={!!selectedAccommodation && isMobile} onOpenChange={(isOpen) => { if (!isOpen) handleCloseDetails(); }}>
             <SheetPortal>
              <SheetOverlay />
              <SheetContent side="right" className="w-[90vw] max-w-md p-0 border-l-0 shadow-2xl" aria-describedby={undefined} aria-description={undefined}>
                   <AccommodationDetailsPanel
                      accommodation={selectedAccommodation}
                      onClose={handleCloseDetails}
                      isSheet={true}
                   />
              </SheetContent>
            </SheetPortal>
          </Sheet>
        )}
      </div>
    </>
  );
}
