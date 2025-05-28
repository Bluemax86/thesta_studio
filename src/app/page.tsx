
"use client";

import { useState, useEffect } from "react";
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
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
          // Continue to render homepage if profile fetch fails for non-essential redirect
        }
      }
      setCheckingAuth(false); // Auth check done, not an admin or no user
    });

    return () => unsubscribe();
  }, [router]);

  const handleSearch = async (query: string) => {
    console.log(`[HomePage] Attempting to call findAccommodations with query: "${query}"`);
    setIsLoadingAiParse(true);
    setError(null);

    if (query) { 
      setParsedRequest(null); 
    }

    try {
      const result = await findAccommodations({ query });
      console.log("[HomePage] findAccommodations result:", result); 
      const { accommodations: fetchedAccommodations, parsedRequest: flowParsedRequest } = result;

      // For empty query (initial load), only set parsedRequest if it's meaningful
      if (!query) {
        if (flowParsedRequest && Object.values(flowParsedRequest).some(v => v !== undefined && v !== null && String(v).trim() !== "")) {
          setParsedRequest(flowParsedRequest);
        } else {
          setParsedRequest(null); 
        }
      } else { 
        setParsedRequest(flowParsedRequest);
      }
      
      setSearchResults(fetchedAccommodations);

      if (query && fetchedAccommodations.length > 0) {
        toast({
          title: "Search Processed",
          description: `Found ${fetchedAccommodations.length} accommodations. ${flowParsedRequest ? 'Parameters interpreted.' : ''}`,
        });
      } else if (query && fetchedAccommodations.length === 0) {
         toast({
          title: "No Results",
          description: "No accommodations found matching your criteria. Try a different search.",
          variant: "default",
        });
      }
      
    } catch (err) {
      console.error("Error finding accommodations:", err);
      const errorMessage = err instanceof Error ? err.message : "An unknown error occurred during search.";
      setError(`Sorry, I couldn't process your request. ${errorMessage}`);
      if (query) {
        toast({
            title: "Search Error",
            description: `Could not process your search query: ${errorMessage}`,
            variant: "destructive",
        });
      }
      setSearchResults([]);
    } finally {
      setIsLoadingAiParse(false);
      if (!query && !initialLoadDone) { 
        setInitialLoadDone(true);
      }
    }
  };
  
  useEffect(() => {
    // Only perform initial search if auth check is done and it's not already done
    if (!checkingAuth && !initialLoadDone) {
      const performInitialSearch = async () => {
        // Double check if user is admin to avoid race condition with the other effect
        if (auth.currentUser) {
          const profileDocRef = doc(db, 'profiles', auth.currentUser.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists() && (profileDocSnap.data() as UserProfile).role === 'admin') {
            // Admin check in the other effect should have redirected, but double-check to avoid call
            return; 
          }
        }
        // Ensure initial search hasn't been done yet to prevent multiple calls
        if (!initialLoadDone) { 
          handleSearch("");
        }
      };
      performInitialSearch();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAuth, initialLoadDone]); // Dependencies ensure this runs when auth state is resolved & initial load status changes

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

  // Only show the card if there's an error OR if parsedRequest is non-null and has actual values
  const shouldShowInterpretedParamsCard = error || (parsedRequest && Object.values(parsedRequest).some(v => v !== undefined && v !== null && String(v).trim() !== ""));

  return (
    <>
      <div className="flex flex-col min-h-screen bg-background">
        <AppHeader />
        <div className="sticky top-16 z-30 bg-background/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="container mx-auto px-4 py-4">
            <ChatbotInterface onSearch={handleSearch} isLoading={isLoadingAiParse} />
          </div>
        </div>

        <main className="flex-grow container mx-auto px-4 py-8">
          {shouldShowInterpretedParamsCard && (
            <Card className="mb-6 shadow-md">
              <CardContent className="p-4">
                {error && (
                   <Alert variant="destructive">
                     <AlertCircle className="h-4 w-4" />
                     <AlertTitle>Search Error</AlertTitle>
                     <AlertDescription>{error}</AlertDescription>
                   </Alert>
                )}
                {parsedRequest && !error && Object.values(parsedRequest).some(v => v !== undefined && v !== null && String(v).trim() !== "") && (
                  <div>
                    <h3 className="font-semibold mb-2 text-lg text-primary-foreground">Interpreted Search Parameters:</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-1 text-sm">
                      {Object.entries(parsedRequest).map(([key, value]) => 
                        (value !== undefined && value !== null && String(value).trim() !== "") && (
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
                isLoading={isLoadingAiParse}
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
              <SheetContent side="right" className="w-[90vw] max-w-md p-0 border-l-0 shadow-2xl" aria-describedby={undefined}> {/* Removed aria-description */}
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
