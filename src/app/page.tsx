
"use client";

import { useState, useEffect } from "react";
import type { Accommodation, ParsedAccommodationRequest as ParsedRequest } from "@/lib/types";
import { mockAccommodations } from "@/lib/mock-data";
import { AppHeader } from "@/components/layout/AppHeader";
import { ChatbotInterface } from "@/components/booking/ChatbotInterface";
import { AccommodationListings } from "@/components/booking/AccommodationListings";
import { AccommodationDetailsPanel } from "@/components/booking/AccommodationDetailsPanel";
import { Sheet, SheetContent, SheetOverlay, SheetPortal } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { parseAccommodationRequest } from "@/ai/flows/parse-accommodation-request";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  const [selectedAccommodation, setSelectedAccommodation] = useState<Accommodation | null>(null);
  const [searchResults, setSearchResults] = useState<Accommodation[]>(mockAccommodations);
  const [isLoadingAiParse, setIsLoadingAiParse] = useState(false);
  const [isLoadingListings, setIsLoadingListings] = useState(false); // For actual data fetching later
  const [parsedRequest, setParsedRequest] = useState<ParsedRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMobile = useIsMobile();
  const { toast } = useToast();

  const handleSearch = async (query: string) => {
    setIsLoadingAiParse(true);
    setError(null);
    setParsedRequest(null); // Clear previous parsed request
    try {
      const parsed = await parseAccommodationRequest({ request: query });
      setParsedRequest(parsed);
      toast({
        title: "Search Processed",
        description: "Found parameters for your search.",
      });
      
      // Simulate filtering based on parsed request
      // In a real app, you'd fetch data from a backend API using these params
      setIsLoadingListings(true);
      // Simple filter example (extend as needed)
      let filteredResults = mockAccommodations;

      if (parsed.adults) {
          filteredResults = filteredResults.filter(acc => acc.maxGuests >= (parsed.adults ?? 0) + (parsed.children ?? 0));
      }

      // Date filtering needs more robust logic with date-fns or similar
      // For now, we'll just show all if dates are mentioned, or log it.
      if (parsed.startDate || parsed.endDate) {
        console.log("Date filtering requested:", parsed.startDate, parsed.endDate);
        // Implement actual date filtering against accommodation.availability here
        // This mock does not implement advanced date range checking
      }
      
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 500));
      setSearchResults(filteredResults);

    } catch (err) {
      console.error("Error parsing request:", err);
      setError("Sorry, I couldn't understand your request. Please try phrasing it differently.");
      toast({
        title: "Search Error",
        description: "Could not process your search query via AI.",
        variant: "destructive",
      });
      setSearchResults(mockAccommodations); // Show all on error or empty
    } finally {
      setIsLoadingAiParse(false);
      setIsLoadingListings(false);
    }
  };

  const handleSelectAccommodation = (accommodation: Accommodation) => {
    setSelectedAccommodation(accommodation);
  };

  const handleCloseDetails = () => {
    setSelectedAccommodation(null);
  };

  // Effect to close sheet when switching to desktop view if an item is selected
  useEffect(() => {
    if (!isMobile && selectedAccommodation && document.querySelector('[data-radix-dialog-default-open="true"]')) {
      // This is a bit of a hack to ensure sheet closes if viewport changes.
      // A more robust solution might involve managing sheet open state more directly with isMobile.
    }
  }, [isMobile, selectedAccommodation]);


  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <div className="sticky top-16 z-30 bg-background/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 py-4">
          <ChatbotInterface onSearch={handleSearch} isLoading={isLoadingAiParse} />
        </div>
      </div>

      <main className="flex-grow container mx-auto px-4 py-8">
        {(error || (parsedRequest && Object.keys(parsedRequest).some(k => parsedRequest[k] !== undefined))) && (
          <Card className="mb-6 shadow-md">
            <CardContent className="p-4">
              {error && (
                 <Alert variant="destructive">
                   <AlertCircle className="h-4 w-4" />
                   <AlertTitle>Search Error</AlertTitle>
                   <AlertDescription>{error}</AlertDescription>
                 </Alert>
              )}
              {parsedRequest && !error && Object.keys(parsedRequest).some(k => parsedRequest[k] !== undefined) && (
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
              isLoading={isLoadingAiParse || isLoadingListings}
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
  );
}
