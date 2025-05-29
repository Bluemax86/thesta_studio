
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
import { format, parseISO, isValid as isValidDate } from 'date-fns';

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
              return; // Admin redirected, don't proceed with homepage logic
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
    console.log(`[HomePage] Attempting to call findAccommodations with query: "${query}"`);
    setIsLoadingAiParse(true);
    setError(null);
    setParsedRequest(null); // Reset parsed request on new search

    try {
      const result = await findAccommodations({ query });
      console.log("[HomePage] findAccommodations result:", result);
      
      const { accommodations: fetchedAccommodations, parsedRequest: flowParsedRequest } = result;

      setSearchResults(fetchedAccommodations);

      if (flowParsedRequest && Object.values(flowParsedRequest).some(v => v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ""))) {
        setParsedRequest(flowParsedRequest);
      } else {
        setParsedRequest(null); // Ensure it's null if no meaningful params
      }

      if (query && fetchedAccommodations.length > 0 && flowParsedRequest) {
        toast({
          title: "Search Processed",
          description: `Found ${fetchedAccommodations.length} accommodations.`,
        });
      } else if (query && fetchedAccommodations.length === 0 && (flowParsedRequest || !query)) {
         toast({
          title: "No Results",
          description: "No accommodations found matching your criteria. Try a different search.",
          variant: "default",
        });
      } else if (query && !flowParsedRequest) {
        // This case might be handled by the error field if the flow sets it.
        // For now, a generic message if parsing failed but flow didn't explicitly error.
        setError("Could not fully interpret your search query. Showing broader results or checking for errors.");
         toast({
          title: "Search Query Issue",
          description: "Could not fully interpret all parameters in your query. Displaying available results.",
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
      setParsedRequest(null);
    } finally {
      setIsLoadingAiParse(false);
      if (!initialLoadDone) { 
        setInitialLoadDone(true);
      }
    }
  };
  
  useEffect(() => {
    if (!checkingAuth && !initialLoadDone) {
      // Check if already redirected or if it's an admin.
      // This effect might run if user is not admin and auth check is complete.
      const performInitialSearch = async () => {
        if (auth.currentUser) {
          const profileDocRef = doc(db, 'profiles', auth.currentUser.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists() && (profileDocSnap.data() as UserProfile).role === 'admin') {
            // Admin check again to ensure no race condition if router.replace hasn't completed.
            return; 
          }
        }
        // Only call handleSearch if initialLoadDone is still false
        // to prevent multiple calls if checkingAuth flips multiple times.
        if (!initialLoadDone) { 
          console.log("[HomePage] Initial load: Calling handleSearch for default accommodations.");
          handleSearch(""); 
        }
      };
      performInitialSearch();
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


  if (checkingAuth && !initialLoadDone) { 
    return (
      <div className="flex flex-col min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg">Loading...</p>
      </div>
    );
  }

  const shouldShowInterpretedParamsCard = error || (parsedRequest && Object.values(parsedRequest).some(v => v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== "")));
  
  const ParameterDisplayItem = ({ label, value, unit }: { label: string; value: any; unit?: string }) => {
    let displayValue = "Not specified";
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        if (value.length > 0) displayValue = value.join(', ');
        else displayValue = "Not specified"; // Handle empty array explicitly
      } else if (String(value).trim() !== "") {
        if ((label === "Start Date" || label === "End Date") && isValidDate(parseISO(String(value)))) {
          displayValue = format(parseISO(String(value)), "MMMM d, yyyy");
        } else {
          displayValue = String(value) + (unit ? ` ${unit}` : "");
        }
      }
    }
    return (
      <li className="flex justify-between">
        <span className="font-medium text-muted-foreground">{label}:</span>
        <span>{displayValue}</span>
      </li>
    );
  };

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
                {parsedRequest && !error && (
                  <div>
                    <h3 className="font-semibold mb-2 text-lg text-primary-foreground">Interpreted Search Parameters:</h3>
                    <ul className="space-y-1 text-sm">
                      <ParameterDisplayItem label="Start Date" value={parsedRequest.startDate} />
                      <ParameterDisplayItem label="End Date" value={parsedRequest.endDate} />
                      <ParameterDisplayItem label="Maximum Number of Days" value={parsedRequest.maxDurationDays} unit="nights" />
                      <ParameterDisplayItem label="Minimum Number of Days" value={parsedRequest.minDurationDays} unit="nights" />
                      <ParameterDisplayItem label="Number of Adults" value={parsedRequest.adults} />
                      {/* Children display can be added if needed: 
                          <ParameterDisplayItem label="Number of Children" value={parsedRequest.children} /> 
                      */}
                      <ParameterDisplayItem label="Amenities" value={parsedRequest.amenities} />
                      <ParameterDisplayItem label="Bedrooms Requested" value={parsedRequest.bedrooms} />
                      <ParameterDisplayItem label="Type of Accommodation" value={(parsedRequest as any).accommodationType} />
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
                isLoading={isLoadingAiParse || (checkingAuth && !initialLoadDone)}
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
              <SheetContent side="right" className="w-[90vw] max-w-md p-0 border-l-0 shadow-2xl" aria-describedby={undefined}> 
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
    
