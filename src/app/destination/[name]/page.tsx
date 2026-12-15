

'use client';

import { useEffect, useState, useMemo, useCallback, useRef, Suspense } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db, auth } from '@/lib/firebase';
import type { Business, Place, UserProfile } from '@/lib/types';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Loader2, Search, LayoutGrid, List, MapPinIcon, X, Crosshair } from 'lucide-react';
import Image from 'next/image';
import { BusinessDetailsPanel } from '@/components/destination/BusinessDetailsPanel';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetPortal, SheetOverlay } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DestinationMap } from '@/components/destination/DestinationMap';
import { Badge } from '@/components/ui/badge';
import { parseBusinessSearch, type ParseBusinessSearchOutput } from '@/ai/flows/parse-business-search-flow';
import { useToast } from "@/hooks/use-toast";
import { getDestinationData } from '@/app/destination/get-destination-data';
import { ShareButton } from '@/components/misc/ShareButton';


function BusinessCard({ business, onSelect, isSelected }: { business: Business, onSelect: (business: Business, source: 'card') => void, isSelected: boolean }) {
    const rawUrl = business.imageUrls && business.imageUrls.length > 0 ? business.imageUrls[0] : null;
    const imageUrl = (rawUrl && rawUrl.startsWith('http')) 
        ? rawUrl 
        : 'https://picsum.photos/600/400';

    return (
        <Card 
            className={cn("overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer group/card", isSelected && "ring-2 ring-primary")}
            onClick={() => onSelect(business, 'card')}
        >
            <div className="relative h-48 w-full">
                <Image 
                    src={imageUrl} 
                    alt={business.name} 
                    fill 
                    style={{ objectFit: 'cover' }} 
                    data-ai-hint="business exterior"
                    unoptimized={true}
                />
            </div>
            <CardContent className="p-4">
                <h3 className="text-xl font-semibold text-primary-foreground hover:text-primary">{business.name}</h3>
                <div className="flex items-center gap-1 flex-wrap mt-1">
                    {business.type.map(t => (
                        <Badge key={t} variant="secondary" className="capitalize">{t}</Badge>
                    ))}
                </div>
                <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{business.description}</p>
            </CardContent>
        </Card>
    );
}

function BusinessListItem({ business, onSelect, isSelected }: { business: Business, onSelect: (business: Business, source: 'list') => void, isSelected: boolean }) {
     const rawUrl = business.imageUrls && business.imageUrls.length > 0 ? business.imageUrls[0] : null;
    const imageUrl = (rawUrl && rawUrl.startsWith('http')) 
        ? rawUrl 
        : 'https://picsum.photos/100/100';

    return (
        <div 
            className={cn("flex items-center gap-4 p-4 rounded-lg cursor-pointer hover:bg-muted transition-colors group/list-item", isSelected && "bg-muted ring-2 ring-primary")}
            onClick={() => onSelect(business, 'list')}
        >
            <Image 
                src={imageUrl} 
                alt={business.name} 
                width={80}
                height={80}
                className="rounded-md object-cover"
                unoptimized={true}
            />
            <div className="flex-grow">
                 <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-semibold">{business.name}</h3>
                    {business.type.map(t => (
                        <Badge key={t} variant="secondary" className="capitalize">{t}</Badge>
                    ))}
                 </div>
                 <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{business.description}</p>
            </div>
        </div>
    );
}

function DestinationPageComponent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();
    const { toast } = useToast();
    
    const destinationName = useMemo(() => {
        const nameFromParam = params.name as string;
        if (!nameFromParam) return '';
        return nameFromParam
            .split('-')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }, [params.name]);

    const [businesses, setBusinesses] = useState<Business[]>([]);
    const [filteredBusinesses, setFilteredBusinesses] = useState<Business[]>([]);
    const [mapBusinesses, setMapBusinesses] = useState<Business[]>([]); // New state for map view
    const [isLoading, setIsLoading] = useState(true);
    const [isSearching, setIsSearching] = useState(false);
    const [isLocating, setIsLocating] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
    const [place, setPlace] = useState<Place | null>(null);
    const mapRef = useRef<HTMLIFrameElement>(null);
    const [initialBusinessHandled, setInitialBusinessHandled] = useState(false);

    const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

    const isMobile = useIsMobile();

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                const profileDoc = await getDoc(doc(db, 'profiles', user.uid));
                if (profileDoc.exists()) {
                    setUserProfile(profileDoc.data() as UserProfile);
                } else {
                    setUserProfile(null);
                }
            } else {
                setUserProfile(null);
            }
        });
        return () => unsubscribe();
    }, []);

    const recordBusinessClick = useCallback(async (business: Business, source: 'map' | 'card' | 'list') => {
        const shouldRecord = !userProfile || (userProfile.role !== 'admin' && userProfile.role !== 'superuser');

        if (!shouldRecord) {
            console.log(`[Analytics] Click ignored for user role: ${userProfile?.role}`);
            return;
        }

        try {
            const functions = getFunctions();
            const recordClickFn = httpsCallable(functions, 'recordBusinessClick');
            
            await recordClickFn({
                businessId: business.id,
                businessName: business.name,
                placeId: business.placeId,
                placeName: business.placeName,
                clickedFrom: source,
            });

            console.log(`[Analytics] Recorded click for ${business.name} from ${source}.`);

        } catch (error) {
            console.error("[Analytics] Error recording business click:", error);
        }
    }, [destinationName, userProfile]);

    const filterBusinesses = useCallback((searchOutput: ParseBusinessSearchOutput, originalQuery: string) => {
        const { businessTypes = [], otherKeywords = [] } = searchOutput;
        const lowerCaseBusinessTypes = businessTypes.map(bt => bt.toLowerCase());
        const lowerCaseKeywords = otherKeywords.map(k => k.toLowerCase());

        if (lowerCaseBusinessTypes.length === 0 && lowerCaseKeywords.length === 0) {
            const fallbackKeywords = originalQuery.toLowerCase().split(' ').filter(Boolean);
             const results = businesses.filter(business => {
                const businessText = `${business.name.toLowerCase()} ${business.description.toLowerCase()}`;
                return fallbackKeywords.some(keyword => businessText.includes(keyword));
            });
            setFilteredBusinesses(results);
            setMapBusinesses(results);
            return;
        }

        let businessPool = new Set<Business>();

        if (lowerCaseBusinessTypes.length > 0) {
            const typeMatchedBusinesses = businesses.filter(business => {
                const businessTypesLower = business.type.map(t => t.toLowerCase());
                return lowerCaseBusinessTypes.some(bt => businessTypesLower.includes(bt));
            });
            typeMatchedBusinesses.forEach(b => businessPool.add(b));
        }
        
        if (lowerCaseKeywords.length > 0) {
             const keywordMatchedBusinesses = businesses.filter(business => {
                const businessText = `${business.name.toLowerCase()} ${business.description.toLowerCase()}`;
                return lowerCaseKeywords.some(keyword => businessText.includes(keyword));
            });
            keywordMatchedBusinesses.forEach(b => businessPool.add(b));
        }

        const initialPoolArray = Array.from(businessPool);

        const scoredBusinesses = initialPoolArray.map(business => {
            let score = 0;
            const businessNameLower = business.name.toLowerCase();
            const businessDescLower = business.description.toLowerCase();
            const businessTypesLower = business.type.map(t => t.toLowerCase());

            if (businessNameLower.includes(originalQuery.toLowerCase())) {
                score += 100;
            }

            if (lowerCaseBusinessTypes.some(bt => businessTypesLower.includes(bt))) {
                score += 20;
            }

            lowerCaseKeywords.forEach(keyword => {
                if (businessNameLower.includes(keyword)) {
                    score += 10;
                }
                if (businessDescLower.includes(keyword)) {
                    score += 5;
                }
            });

            return { business, score };
        });

        const sorted = scoredBusinesses.sort((a, b) => b.score - a.score);
        const finalResults = sorted.map(item => item.business);

        setFilteredBusinesses(finalResults);
        setMapBusinesses(finalResults);

    }, [businesses]);


    const handleSearch = useCallback(async () => {
        if (searchTerm.trim() === '') {
            setFilteredBusinesses(businesses);
            setMapBusinesses(businesses);
            return;
        }
        setIsSearching(true);
        try {
            const result = await parseBusinessSearch({ query: searchTerm });
            filterBusinesses(result, searchTerm);
        } catch (error) {
            console.error("AI search failed, falling back to simple search.", error);
            toast({
                title: "AI Search Failed",
                description: "Falling back to a simple keyword search.",
                variant: "destructive"
            });
            const fallbackResult: ParseBusinessSearchOutput = { otherKeywords: searchTerm.split(' ') };
            filterBusinesses(fallbackResult, searchTerm);
        } finally {
            setIsSearching(false);
        }
    }, [searchTerm, businesses, filterBusinesses, toast]);

    const clearSearch = () => {
        setSearchTerm('');
        setFilteredBusinesses(businesses);
        setMapBusinesses(businesses);
    };


    useEffect(() => {
        if (!destinationName) return;

        async function fetchBusinessesAndMetadata() {
            setIsLoading(true);
            try {
                const { businesses: fetchedBusinesses, place: placeData } = await getDestinationData(destinationName);
                setBusinesses(fetchedBusinesses);
                setFilteredBusinesses(fetchedBusinesses);
                setMapBusinesses(fetchedBusinesses);
                if (placeData) {
                    setPlace(placeData as Place);
                }
            } catch (error) {
                console.error("Error fetching businesses or metadata:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchBusinessesAndMetadata();
    }, [destinationName]);

    // Effect to handle deep linking via query parameter
    useEffect(() => {
        if (businesses.length > 0 && !initialBusinessHandled) {
            const businessIdFromUrl = searchParams.get('business');
            if (businessIdFromUrl) {
                const foundBusiness = businesses.find(b => b.id === businessIdFromUrl);
                if (foundBusiness) {
                    setSelectedBusiness(foundBusiness);
                }
            }
            setInitialBusinessHandled(true);
        }
    }, [businesses, searchParams, initialBusinessHandled]);


    const handleSelectBusiness = useCallback((business: Business, source: 'map' | 'card' | 'list') => {
        setSelectedBusiness(business);
        recordBusinessClick(business, source);
 
        const currentSearchParams = new URLSearchParams(window.location.search);
        currentSearchParams.set('business', business.id);
        router.replace(`${window.location.pathname}?${currentSearchParams.toString()}`, { scroll: false });
    }, [recordBusinessClick, router]);

    const handleCloseDetails = useCallback(() => {
        setSelectedBusiness(null);
        const currentSearchParams = new URLSearchParams(window.location.search);
        currentSearchParams.delete('business');
        router.replace(`${window.location.pathname}?${currentSearchParams.toString()}`, { scroll: false });
    }, [router]);
    
    const destinationCoordinates = useMemo(() => {
        if (place?.coordinates) {
            return place.coordinates;
        }
        return '17.7418, -88.0250';
    }, [place]);
    
    const handleFindMe = () => {
        if (!navigator.geolocation) {
            toast({
                title: "Geolocation Not Supported",
                description: "Your browser does not support geolocation.",
                variant: "destructive",
            });
            return;
        }

        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                if (mapRef.current?.contentWindow) {
                    mapRef.current.contentWindow.postMessage({
                        type: 'showUserLocation',
                        lat: latitude,
                        lng: longitude,
                    }, window.location.origin);
                }
                setIsLocating(false);
                toast({
                    title: "Location Found!",
                    description: "Showing your current position on the map.",
                });
            },
            (error) => {
                setIsLocating(false);
                let message = "An unknown error occurred.";
                if (error.code === error.PERMISSION_DENIED) {
                    message = "You denied the request for Geolocation.";
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    message = "Location information is unavailable.";
                } else if (error.code === error.TIMEOUT) {
                    message = "The request to get user location timed out.";
                }
                toast({
                    title: "Geolocation Error",
                    description: message,
                    variant: "destructive",
                });
                console.error("Geolocation error:", error);
            }
        );
    };

    return (
        <div className="flex flex-col min-h-screen bg-background">
            <AppHeader />
            <main className="flex-grow container mx-auto px-4 pb-4 md:py-8">
                <div className="text-center my-4 md:my-6 md:pt-0">
                    <h1 className="text-2xl md:text-4xl font-bold tracking-tight">Explore {destinationName}</h1>
                    <p className="mt-1 md:mt-2 text-sm md:text-lg text-muted-foreground">Discover the best places to eat, stay, and visit.</p>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); handleSearch(); }} className="mb-4 md:mb-6 max-w-2xl mx-auto">
                    <div className="relative flex items-center">
                        <Search className="absolute left-3 h-5 w-5 text-muted-foreground" />
                        <Input
                            type="text"
                            placeholder="e.g., 'find me a place with food and drinks' or 'Salty Siren'"
                            className="pl-10 pr-10 w-full text-base"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            disabled={isSearching}
                        />
                        {searchTerm && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute right-20 h-7 w-7"
                                onClick={clearSearch}
                                disabled={isSearching}
                                aria-label="Clear search"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        )}
                        <Button type="submit" disabled={isSearching || !searchTerm.trim()} className="ml-2">
                            {isSearching ? <Loader2 className="h-5 w-5 animate-spin"/> : 'Search'}
                        </Button>
                    </div>
                </form>
                
                <Tabs defaultValue="map" className="w-full">
                    <div className="flex justify-between items-center mb-4">
                        <TabsList className="grid w-full grid-cols-3 md:w-auto md:inline-flex">
                            <TabsTrigger value="map"><MapPinIcon className="mr-2"/>Map View</TabsTrigger>
                            <TabsTrigger value="card"><LayoutGrid className="mr-2"/>Card View</TabsTrigger>
                            <TabsTrigger value="list"><List className="mr-2"/>List View</TabsTrigger>
                        </TabsList>
                         <Button 
                            variant="custom" 
                            onClick={handleFindMe} 
                            disabled={isLocating} 
                            className="ml-4 hidden md:flex"
                        >
                           {isLocating ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Crosshair className="mr-2 h-4 w-4"/>}
                           Find Me
                        </Button>
                        <Button 
                            variant="custom" 
                            onClick={handleFindMe} 
                            disabled={isLocating} 
                            className="ml-4 md:hidden"
                            size="icon"
                        >
                           {isLocating ? <Loader2 className="h-4 w-4 animate-spin"/> : <Crosshair className="h-4 w-4"/>}
                           <span className="sr-only">Find Me</span>
                        </Button>
                    </div>
                    
                    <div className="flex flex-col md:flex-row gap-6">
                        <div className={cn("transition-all duration-300 ease-in-out", selectedBusiness && !isMobile ? "w-full md:w-3/5 lg:w-2/3" : "w-full")}>
                            {isLoading || isSearching ? (
                                <div className="flex justify-center items-center py-10">
                                    <Loader2 className="h-12 w-12 animate-spin text-primary" />
                                </div>
                            ) : (
                                <>
                                <TabsContent value="map">
                                    <DestinationMap
                                        ref={mapRef}
                                        businesses={mapBusinesses} 
                                        center={destinationCoordinates}
                                        onSelectBusiness={handleSelectBusiness}
                                        selectedBusinessId={selectedBusiness?.id}
                                    />
                                </TabsContent>
                                <TabsContent value="card">
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                        {filteredBusinesses.length > 0 ? (
                                            filteredBusinesses.map(business => (
                                                <BusinessCard 
                                                    key={business.id} 
                                                    business={business} 
                                                    onSelect={handleSelectBusiness}
                                                    isSelected={selectedBusiness?.id === business.id}
                                                />
                                            ))
                                        ) : (
                                            <p className="text-muted-foreground col-span-full text-center">No businesses found matching your search.</p>
                                        )}
                                    </div>
                                </TabsContent>
                                <TabsContent value="list">
                                     <div className="space-y-2">
                                        {filteredBusinesses.length > 0 ? (
                                            filteredBusinesses.map(business => (
                                                <BusinessListItem
                                                    key={business.id}
                                                    business={business}
                                                    onSelect={handleSelectBusiness}
                                                    isSelected={selectedBusiness?.id === business.id}
                                                />
                                            ))
                                        ) : (
                                            <p className="text-muted-foreground text-center">No businesses found matching your search.</p>
                                        )}
                                    </div>
                                </TabsContent>
                                </>
                            )}
                        </div>
                         {selectedBusiness && !isMobile && (
                            <div className="hidden md:block md:w-2/fivth lg:w-1/3 sticky top-24 h-[calc(100vh-7rem-env(safe-area-inset-bottom))] self-start">
                                <BusinessDetailsPanel
                                business={selectedBusiness}
                                onClose={handleCloseDetails}
                                />
                            </div>
                        )}
                    </div>
                </Tabs>
            </main>

            {selectedBusiness && isMobile && (
              <Sheet open={!!selectedBusiness && isMobile} onOpenChange={(isOpen) => { if (!isOpen) handleCloseDetails(); }}>
                 <SheetPortal>
                  <SheetOverlay />
                  <SheetContent side="right" className="w-[90vw] max-w-md p-0 border-l-0 shadow-2xl">
                        <SheetHeader className="hidden">
                           <SheetTitle>Business Details</SheetTitle>
                        </SheetHeader>
                       <BusinessDetailsPanel
                          business={selectedBusiness}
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


export default function DestinationPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <DestinationPageComponent />
        </Suspense>
    )
}
