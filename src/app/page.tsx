
"use client";

import { useState, useEffect } from "react";
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { Accommodation, UserProfile } from "@/lib/types";
import { type ParseAccommodationRequestOutput } from "@/ai/flows/parse-accommodation-request";
import { AppHeader } from "@/components/layout/AppHeader";
import { ChatbotInterface } from "@/components/booking/ChatbotInterface";
import { AccommodationListings } from "@/components/booking/AccommodationListings";
import { AccommodationDetailsPanel } from "@/components/booking/AccommodationDetailsPanel";
import { Sheet, SheetContent, SheetOverlay, SheetPortal } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { findAccommodations, type FindAccommodationsOutput } from "@/ai/flows/find-accommodations-flow";
import { AlertCircle, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { format, parseISO, isValid as isValidDate } from 'date-fns';

export default function HomePage() {
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const [selectedAccommodation, setSelectedAccommodation] = useState<Accommodation | null>(null);
  const [searchResults, setSearchResults] = useState<Accommodation[]>([]);
  const [isLoadingAiParse, setIsLoadingAiParse] = useState(false);
  const [parsedRequest, setParsedRequest] = useState<ParseAccommodationRequestOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isParamsExpanded, setIsParamsExpanded] = useState(true);


  const isMobile = useIsMobile();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && auth.currentUser) { // Ensure auth.currentUser is also checked
        try {
          const profileDocRef = doc(db, 'profiles', auth.currentUser.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists()) {
            const userProfile = profileDocSnap.data() as UserProfile;
            if (userProfile.role === 'admin') {
              router.replace('/admin/dashboard');
              return; // Important to return to prevent further state updates on this page
            }
          }
        } catch (profileError) {
          console.error("Error fetching user profile for admin redirect:", profileError);
          // Allow non-admin users to proceed to homepage
        }
      }
      setCheckingAuth(false); // Auth check complete, allow page to render or initial search to run
    });

    return () => unsubscribe();
  }, [router]);

  const handleSearch = async (query: string) => {
    console.log(`[HomePage] Attempting to call findAccommodations with query: "${query}"`);
    setIsLoadingAiParse(true);
    setError(null);
    setParsedRequest(null); // Reset parsed request before new search

    try {
      const result: FindAccommodationsOutput = await findAccommodations({ query });
      console.log("[HomePage] findAccommodations result:", result);

      const { accommodations: fetchedAccommodations, parsedRequest: flowParsedRequest, error: flowError } = result;

      setSearchResults(fetchedAccommodations);

      if (flowError) {
        setError(flowError);
        setParsedRequest(null);
      } else if (flowParsedRequest && Object.values(flowParsedRequest).some(v => v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ""))) {
        setParsedRequest(flowParsedRequest);
      } else {
        // If query was empty and no specific params were parsed, don't set parsedRequest to an empty object.
        // Only set it if the AI genuinely parsed something or if there's an error to display.
        if (query.trim() !== "") {
            setParsedRequest(flowParsedRequest || null); // Keep null if AI returns nothing meaningful
        } else {
            setParsedRequest(null); // Explicitly null for initial empty query
        }
      }

    } catch (err) {
      console.error("Error finding accommodations on client:", err);
      const errorMessage = err instanceof Error ? err.message : "An unknown error occurred during search.";
      setError(`Sorry, I couldn't process your request. ${errorMessage}`);
      setSearchResults([]); // Clear results on error
      setParsedRequest(null); // Clear parsed request on error
    } finally {
      setIsLoadingAiParse(false);
      if (!initialLoadDone) {
        setInitialLoadDone(true);
      }
    }
  };

  useEffect(() => {
    if (!checkingAuth && !initialLoadDone) {
      // Check again if the user is admin before initial search
      // This handles cases where auth state might resolve after the first check
      const performInitialSearch = async () => {
        if (auth.currentUser) {
          const profileDocRef = doc(db, 'profiles', auth.currentUser.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists() && (profileDocSnap.data() as UserProfile).role === 'admin') {
            // Admin already redirected or will be by the other effect, so no initial search needed here.
            return;
          }
        }
        // If not an admin, or no user, proceed with initial search.
        if (!initialLoadDone) { // Double check to prevent race conditions
          console.log("[HomePage] Initial load: Calling handleSearch for default accommodations.");
          await handleSearch("");
        }
      };
      performInitialSearch();
    }
  }, [checkingAuth, initialLoadDone]); // Removed handleSearch from dependencies as it's stable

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

  const ParameterDisplayItem = ({ label, value, unit }: { label: string; value: any; unit?: string }) => {
    let displayValue = "Not specified";
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        if (value.length > 0) displayValue = value.join(', ');
        else displayValue = "Not specified"; // Handle empty array for amenities
      } else if (String(value).trim() !== "") {
        if ((label === "Start Date" || label === "End Date") && typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}$/) && isValidDate(parseISO(value))) {
          displayValue = format(parseISO(value), "MMMM d, yyyy");
        } else if (typeof value === 'number' && unit) {
          displayValue = `${value} ${unit}${value > 1 || value === 0 ? 's' : ''}`;
        } else {
          displayValue = String(value);
        }
      }
    }
    return (
      <li className="flex justify-between text-sm py-1">
        <span className="font-medium text-muted-foreground">{label}:</span>
        <span className="text-right">{displayValue}</span>
      </li>
    );
  };

  const shouldShowInterpretedParamsCard = error || (parsedRequest && Object.values(parsedRequest).some(v => v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== "")));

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
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <CardTitle className="text-lg">
                  {error ? "Search Error" : "Interpreted Search Parameters:"}
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsParamsExpanded(!isParamsExpanded)}
                  aria-label={isParamsExpanded ? "Collapse parameters" : "Expand parameters"}
                >
                  {isParamsExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                </Button>
              </CardHeader>
              {isParamsExpanded && (
                <CardContent className="p-4 pt-0">
                  {error && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Search Error</AlertTitle>
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  {parsedRequest && !error && (
                    <div>
                      <ul className="space-y-0 divide-y divide-border">
                        <ParameterDisplayItem label="Start Date" value={parsedRequest.startDate} />
                        <ParameterDisplayItem label="End Date" value={parsedRequest.endDate} />
                        <ParameterDisplayItem label="Max Duration" value={parsedRequest.maxDurationDays} unit="night" />
                        <ParameterDisplayItem label="Min Duration" value={parsedRequest.minDurationDays} unit="night" />
                        <ParameterDisplayItem label="Adults" value={parsedRequest.adults} />
                        <ParameterDisplayItem label="Children" value={parsedRequest.children} />
                        <ParameterDisplayItem label="Amenities" value={parsedRequest.amenities} />
                        <ParameterDisplayItem label="Bedrooms" value={parsedRequest.bedrooms} />
                        <ParameterDisplayItem label="Accommodation Type" value={parsedRequest.accommodationType} />
                      </ul>
                    </div>
                  )}
                </CardContent>
              )}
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
