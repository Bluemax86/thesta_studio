'use client';

import { useEffect, useState, useMemo, useCallback, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db, auth } from '@/lib/firebase';
import type { Business, Place, UserProfile } from '@/lib/types';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Loader2,
  Search,
  LayoutGrid,
  List,
  MapPinIcon,
  X,
  Crosshair,
  Heart,
  Clock,
  Navigation,
  WifiOff,
  BadgeCheck,
} from 'lucide-react';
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
import { useFavorites } from '@/hooks/use-favorites';
import {
  calculateDistanceKm,
  formatDistance,
  isBusinessOpenNow,
  parseCoordinates,
  type Coordinates,
} from '@/lib/business-helpers';

export interface DestinationBusinessType {
  name: string;
  pinColor?: string;
}

export interface DestinationInitialData {
  businesses: Business[];
  place: Place | null;
  businessTypes: DestinationBusinessType[];
}

interface DestinationPageClientProps {
  destinationName: string;
  initialData: DestinationInitialData | null;
}

function BusinessCard({
  business,
  onSelect,
  isSelected,
  isFavorite,
  onToggleFavorite,
  distanceLabel,
}: {
  business: Business;
  onSelect: (business: Business, source: 'card') => void;
  isSelected: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  distanceLabel?: string | null;
}) {
  const rawUrl = business.imageUrls && business.imageUrls.length > 0 ? business.imageUrls[0] : null;
  const imageUrl =
    rawUrl && rawUrl.startsWith('http') ? rawUrl : 'https://picsum.photos/600/400';
  const openStatus = isBusinessOpenNow(business.hoursOfOperation);

  return (
    <Card
      className={cn(
        "overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer group/card",
        isSelected && "ring-2 ring-primary"
      )}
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
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={isFavorite ? `Remove ${business.name} from saved` : `Save ${business.name}`}
          className="absolute top-2.5 right-2.5 z-10 rounded-full bg-white/90 p-2 shadow-md transition-transform hover:scale-105"
        >
          <Heart
            className={cn(
              "h-4 w-4",
              isFavorite ? "fill-red-500 text-red-500" : "text-slate-700"
            )}
          />
        </button>
        {openStatus.status === 'open' && (
          <Badge className="absolute top-2.5 left-2.5 bg-emerald-600 text-white hover:bg-emerald-600">
            Open Now
          </Badge>
        )}
      </div>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="text-xl font-semibold text-primary-foreground hover:text-primary truncate">
              {business.name}
            </h3>
            {business.verified && (
              <BadgeCheck className="h-4 w-4 text-green-600 shrink-0" aria-label="Verified" />
            )}
          </div>
          {distanceLabel && (
            <span className="text-xs text-muted-foreground whitespace-nowrap pt-1">
              {distanceLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 flex-wrap mt-1">
          {business.type.map((t) => (
            <Badge key={t} variant="secondary" className="capitalize">
              {t}
            </Badge>
          ))}
        </div>
        <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{business.description}</p>
      </CardContent>
    </Card>
  );
}

function BusinessListItem({
  business,
  onSelect,
  isSelected,
  isFavorite,
  onToggleFavorite,
  distanceLabel,
}: {
  business: Business;
  onSelect: (business: Business, source: 'list') => void;
  isSelected: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  distanceLabel?: string | null;
}) {
  const rawUrl = business.imageUrls && business.imageUrls.length > 0 ? business.imageUrls[0] : null;
  const imageUrl =
    rawUrl && rawUrl.startsWith('http') ? rawUrl : 'https://picsum.photos/100/100';
  const openStatus = isBusinessOpenNow(business.hoursOfOperation);

  return (
    <div
      className={cn(
        "flex items-center gap-4 p-4 rounded-lg cursor-pointer hover:bg-muted transition-colors group/list-item",
        isSelected && "bg-muted ring-2 ring-primary"
      )}
      onClick={() => onSelect(business, 'list')}
    >
      <Image
        src={imageUrl}
        alt={business.name}
        width={80}
        height={80}
        className="rounded-md object-cover h-20 w-20 shrink-0"
        unoptimized={true}
      />
      <div className="flex-grow min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-lg font-semibold truncate">{business.name}</h3>
          {business.verified && (
            <BadgeCheck className="h-4 w-4 text-green-600 shrink-0" aria-label="Verified" />
          )}
          {openStatus.status === 'open' && (
            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-xs">
              Open Now
            </Badge>
          )}
          {distanceLabel && (
            <Badge variant="outline" className="text-xs font-normal">
              {distanceLabel}
            </Badge>
          )}
          {business.type.map((t) => (
            <Badge key={t} variant="secondary" className="capitalize">
              {t}
            </Badge>
          ))}
        </div>
        <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{business.description}</p>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-label={isFavorite ? `Remove ${business.name} from saved` : `Save ${business.name}`}
        className="p-2 rounded-full hover:bg-background shrink-0"
      >
        <Heart
          className={cn(
            "h-5 w-5",
            isFavorite ? "fill-red-500 text-red-500" : "text-muted-foreground"
          )}
        />
      </button>
    </div>
  );
}

function DestinationInner({ destinationName, initialData }: DestinationPageClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const { favoriteIds, toggleFavorite, isFavorite } = useFavorites();

  const [businesses, setBusinesses] = useState<Business[]>(initialData?.businesses ?? []);
  const [aiMatchedBusinesses, setAiMatchedBusinesses] = useState<Business[] | null>(null);
  const [businessTypes, setBusinessTypes] = useState<DestinationBusinessType[]>(
    initialData?.businessTypes ?? []
  );
  const [place, setPlace] = useState<Place | null>(initialData?.place ?? null);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortByDistance, setSortByDistance] = useState(false);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);

  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const mapRef = useRef<HTMLIFrameElement>(null);
  const [initialBusinessHandled, setInitialBusinessHandled] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const isMobile = useIsMobile();

  const cacheKey = `thesta:destination:${destinationName.toLowerCase()}`;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const profileDoc = await getDoc(doc(db, 'profiles', user.uid));
        setUserProfile(profileDoc.exists() ? (profileDoc.data() as UserProfile) : null);
      } else {
        setUserProfile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!destinationName) return;

    if (initialData) {
      try {
        window.localStorage.setItem(cacheKey, JSON.stringify(initialData));
      } catch {
        // Ignore storage quota errors
      }
      return;
    }

    async function fetchOrLoadCached() {
      setIsLoading(true);
      try {
        const data = await getDestinationData(destinationName);
        setBusinesses(data.businesses);
        setPlace(data.place);
        setBusinessTypes(data.businessTypes);
        setIsOfflineFallback(false);
        try {
          window.localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
          // Ignore storage quota errors
        }
      } catch (error) {
        console.error('Error fetching businesses, checking offline cache:', error);
        try {
          const cached = window.localStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached) as DestinationInitialData;
            setBusinesses(parsed.businesses || []);
            setPlace(parsed.place || null);
            setBusinessTypes(parsed.businessTypes || []);
            setIsOfflineFallback(true);
          }
        } catch {
          // Ignore invalid cache
        }
      } finally {
        setIsLoading(false);
      }
    }

    fetchOrLoadCached();
  }, [destinationName, initialData, cacheKey]);

  const recordBusinessClick = useCallback(
    async (business: Business, source: 'map' | 'card' | 'list') => {
      const shouldRecord =
        !userProfile || (userProfile.role !== 'admin' && userProfile.role !== 'superuser');

      if (!shouldRecord) {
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
      } catch (error) {
        console.error('[Analytics] Error recording business click:', error);
      }
    },
    [userProfile]
  );

  const filterByAiOutput = useCallback(
    (searchOutput: ParseBusinessSearchOutput, originalQuery: string): Business[] => {
      const { businessTypes: matchedTypes = [], otherKeywords = [] } = searchOutput;
      const lowerCaseBusinessTypes = matchedTypes.map((bt) => bt.toLowerCase());
      const lowerCaseKeywords = otherKeywords.map((k) => k.toLowerCase()).filter(Boolean);

      if (lowerCaseBusinessTypes.length === 0 && lowerCaseKeywords.length === 0) {
        const fallbackKeywords = originalQuery.toLowerCase().split(/\s+/).filter(Boolean);
        return businesses.filter((business) => {
          const businessText = `${business.name.toLowerCase()} ${business.description.toLowerCase()}`;
          return fallbackKeywords.some((keyword) => businessText.includes(keyword));
        });
      }

      const businessPool = new Set<Business>();

      if (lowerCaseBusinessTypes.length > 0) {
        businesses
          .filter((business) => {
            const typesLower = business.type.map((t) => t.toLowerCase());
            return lowerCaseBusinessTypes.some((bt) => typesLower.includes(bt));
          })
          .forEach((b) => businessPool.add(b));
      }

      if (lowerCaseKeywords.length > 0) {
        businesses
          .filter((business) => {
            const businessText = `${business.name.toLowerCase()} ${business.description.toLowerCase()}`;
            return lowerCaseKeywords.some((keyword) => businessText.includes(keyword));
          })
          .forEach((b) => businessPool.add(b));
      }

      return Array.from(businessPool)
        .map((business) => {
          let score = 0;
          const nameLower = business.name.toLowerCase();
          const descLower = business.description.toLowerCase();
          const typesLower = business.type.map((t) => t.toLowerCase());

          if (nameLower.includes(originalQuery.toLowerCase())) score += 100;
          if (lowerCaseBusinessTypes.some((bt) => typesLower.includes(bt))) score += 20;

          lowerCaseKeywords.forEach((keyword) => {
            if (nameLower.includes(keyword)) score += 10;
            if (descLower.includes(keyword)) score += 5;
          });

          return { business, score };
        })
        .sort((a, b) => b.score - a.score)
        .map((item) => item.business);
    },
    [businesses]
  );

  const handleSearch = useCallback(async () => {
    if (searchTerm.trim() === '') {
      setAiMatchedBusinesses(null);
      return;
    }
    setIsSearching(true);
    try {
      const result = await parseBusinessSearch({ query: searchTerm });
      setAiMatchedBusinesses(filterByAiOutput(result, searchTerm));
    } catch (error) {
      console.error('AI search failed, falling back to simple search.', error);
      toast({
        title: 'Using Quick Keyword Search',
        description: 'AI search unavailable right now; showing keyword matches.',
      });
      const fallbackResult: ParseBusinessSearchOutput = {
        otherKeywords: searchTerm.trim().split(/\s+/).filter(Boolean),
      };
      setAiMatchedBusinesses(filterByAiOutput(fallbackResult, searchTerm));
    } finally {
      setIsSearching(false);
    }
  }, [searchTerm, filterByAiOutput, toast]);

  const clearSearch = () => {
    setSearchTerm('');
    setAiMatchedBusinesses(null);
  };

  // Available categories present in this destination (preserving configured colors)
  const activeCategories = useMemo(() => {
    const presentTypes = new Set<string>();
    businesses.forEach((b) => b.type.forEach((t) => presentTypes.add(t.toLowerCase())));

    const colorLookup = new Map<string, string | undefined>();
    businessTypes.forEach((bt) => colorLookup.set(bt.name.toLowerCase(), bt.pinColor));

    return Array.from(presentTypes)
      .sort()
      .map((name) => ({ name, pinColor: colorLookup.get(name) }));
  }, [businesses, businessTypes]);

  const distanceByBusinessId = useMemo(() => {
    const map = new Map<string, number>();
    if (!userLocation) return map;

    businesses.forEach((b) => {
      const coordsStr = b.contactInfo?.find((c) => c.type.toLowerCase() === 'coordinates')?.value;
      const coords = parseCoordinates(coordsStr);
      if (coords) {
        map.set(b.id, calculateDistanceKm(userLocation, coords));
      }
    });
    return map;
  }, [businesses, userLocation]);

  const filteredBusinesses = useMemo(() => {
    let list = aiMatchedBusinesses ?? businesses;

    if (selectedCategory !== 'all') {
      const cat = selectedCategory.toLowerCase();
      list = list.filter((b) => b.type.some((t) => t.toLowerCase() === cat));
    }

    if (onlyOpenNow) {
      list = list.filter((b) => isBusinessOpenNow(b.hoursOfOperation).status === 'open');
    }

    if (onlyFavorites) {
      list = list.filter((b) => favoriteIds.has(b.id));
    }

    if (sortByDistance && userLocation) {
      list = [...list].sort((a, b) => {
        const da = distanceByBusinessId.get(a.id) ?? Number.POSITIVE_INFINITY;
        const db = distanceByBusinessId.get(b.id) ?? Number.POSITIVE_INFINITY;
        return da - db;
      });
    }

    return list;
  }, [
    aiMatchedBusinesses,
    businesses,
    selectedCategory,
    onlyOpenNow,
    onlyFavorites,
    favoriteIds,
    sortByDistance,
    userLocation,
    distanceByBusinessId,
  ]);

  useEffect(() => {
    if (businesses.length > 0 && !initialBusinessHandled) {
      const businessIdFromUrl = searchParams.get('business');
      if (businessIdFromUrl) {
        const foundBusiness = businesses.find((b) => b.id === businessIdFromUrl);
        if (foundBusiness) {
          setSelectedBusiness(foundBusiness);
        }
      }
      setInitialBusinessHandled(true);
    }
  }, [businesses, searchParams, initialBusinessHandled]);

  const handleSelectBusiness = useCallback(
    (business: Business, source: 'map' | 'card' | 'list') => {
      setSelectedBusiness(business);
      recordBusinessClick(business, source);

      const currentSearchParams = new URLSearchParams(window.location.search);
      currentSearchParams.set('business', business.id);
      router.replace(`${window.location.pathname}?${currentSearchParams.toString()}`, {
        scroll: false,
      });
    },
    [recordBusinessClick, router]
  );

  const handleCloseDetails = useCallback(() => {
    setSelectedBusiness(null);
    const currentSearchParams = new URLSearchParams(window.location.search);
    currentSearchParams.delete('business');
    const query = currentSearchParams.toString();
    router.replace(query ? `${window.location.pathname}?${query}` : window.location.pathname, {
      scroll: false,
    });
  }, [router]);

  const destinationCoordinates = useMemo(() => {
    if (place?.coordinates) return place.coordinates;
    return '17.7418, -88.0250';
  }, [place]);

  const requestUserLocation = useCallback(
    (enableDistanceSort: boolean) => {
      if (!navigator.geolocation) {
        toast({
          title: 'Geolocation Not Supported',
          description: 'Your browser does not support geolocation.',
          variant: 'destructive',
        });
        return;
      }

      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setUserLocation(coords);
          if (enableDistanceSort) {
            setSortByDistance(true);
          }
          if (mapRef.current?.contentWindow) {
            mapRef.current.contentWindow.postMessage(
              { type: 'showUserLocation', lat: coords.lat, lng: coords.lng },
              window.location.origin
            );
          }
          setIsLocating(false);
          toast({
            title: 'Location Found!',
            description: enableDistanceSort
              ? 'Sorted businesses by distance from you.'
              : 'Showing your current position on the map.',
          });
        },
        (error) => {
          setIsLocating(false);
          let message = 'An unknown error occurred.';
          if (error.code === error.PERMISSION_DENIED) {
            message = 'You denied the request for Geolocation.';
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            message = 'Location information is unavailable.';
          } else if (error.code === error.TIMEOUT) {
            message = 'The request to get user location timed out.';
          }
          toast({
            title: 'Geolocation Error',
            description: message,
            variant: 'destructive',
          });
        }
      );
    },
    [toast]
  );

  const handleToggleNearMe = () => {
    if (sortByDistance) {
      setSortByDistance(false);
      return;
    }
    if (userLocation) {
      setSortByDistance(true);
    } else {
      requestUserLocation(true);
    }
  };

  const getDistanceLabel = (businessId: string) => {
    const km = distanceByBusinessId.get(businessId);
    return km !== undefined ? formatDistance(km) : null;
  };

  const savedCountInDestination = useMemo(
    () => businesses.filter((b) => favoriteIds.has(b.id)).length,
    [businesses, favoriteIds]
  );

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AppHeader />
      <main className="flex-grow container mx-auto px-4 pb-4 md:py-8">
        <div className="text-center my-4 md:my-6 md:pt-0">
          <h1 className="text-2xl md:text-4xl font-bold tracking-tight">
            Explore {destinationName}
          </h1>
          <p className="mt-1 md:mt-2 text-sm md:text-lg text-muted-foreground">
            Discover local businesses, dining, tours, and activities.
          </p>
          {isOfflineFallback && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
              <WifiOff className="h-3.5 w-3.5" />
              Offline mode — showing saved directory
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="mb-4 max-w-2xl mx-auto"
        >
          <div className="relative flex items-center">
            <Search className="absolute left-3 h-5 w-5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="e.g., 'coffee and breakfast' or 'golf cart rental'"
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
            <Button type="submit" disabled={isSearching} className="ml-2">
              {isSearching ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Search'}
            </Button>
          </div>
        </form>

        {/* Quick Consumer Filters */}
        <div className="mb-4 space-y-2.5 max-w-5xl mx-auto">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <Button
              type="button"
              size="sm"
              variant={selectedCategory === 'all' ? 'default' : 'outline'}
              onClick={() => setSelectedCategory('all')}
              className="shrink-0 rounded-full"
            >
              All ({businesses.length})
            </Button>
            {activeCategories.map((cat) => (
              <Button
                key={cat.name}
                type="button"
                size="sm"
                variant={selectedCategory === cat.name ? 'default' : 'outline'}
                onClick={() =>
                  setSelectedCategory((prev) => (prev === cat.name ? 'all' : cat.name))
                }
                className="shrink-0 rounded-full capitalize"
              >
                {cat.pinColor && (
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: cat.pinColor }}
                  />
                )}
                {cat.name}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={onlyOpenNow ? 'default' : 'outline'}
              onClick={() => setOnlyOpenNow((prev) => !prev)}
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              Open Now
            </Button>
            <Button
              type="button"
              size="sm"
              variant={sortByDistance ? 'default' : 'outline'}
              onClick={handleToggleNearMe}
              disabled={isLocating}
            >
              {isLocating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="mr-1.5 h-3.5 w-3.5" />
              )}
              Near Me
            </Button>
            <Button
              type="button"
              size="sm"
              variant={onlyFavorites ? 'default' : 'outline'}
              onClick={() => setOnlyFavorites((prev) => !prev)}
            >
              <Heart
                className={cn(
                  'mr-1.5 h-3.5 w-3.5',
                  onlyFavorites && 'fill-current'
                )}
              />
              Saved ({savedCountInDestination})
            </Button>
            {(selectedCategory !== 'all' || onlyOpenNow || onlyFavorites || aiMatchedBusinesses) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelectedCategory('all');
                  setOnlyOpenNow(false);
                  setOnlyFavorites(false);
                  clearSearch();
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue="map" className="w-full">
          <div className="flex justify-between items-center mb-4">
            <TabsList className="grid w-full grid-cols-3 md:w-auto md:inline-flex">
              <TabsTrigger value="map">
                <MapPinIcon className="mr-2" />
                Map View
              </TabsTrigger>
              <TabsTrigger value="card">
                <LayoutGrid className="mr-2" />
                Card View
              </TabsTrigger>
              <TabsTrigger value="list">
                <List className="mr-2" />
                List View
              </TabsTrigger>
            </TabsList>
            <Button
              variant="custom"
              onClick={() => requestUserLocation(false)}
              disabled={isLocating}
              className="ml-4 hidden md:flex"
            >
              {isLocating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="mr-2 h-4 w-4" />
              )}
              Find Me
            </Button>
            <Button
              variant="custom"
              onClick={() => requestUserLocation(false)}
              disabled={isLocating}
              className="ml-4 md:hidden"
              size="icon"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="h-4 w-4" />
              )}
              <span className="sr-only">Find Me</span>
            </Button>
          </div>

          <div className="flex flex-col md:flex-row gap-6">
            <div
              className={cn(
                'transition-all duration-300 ease-in-out',
                selectedBusiness && !isMobile ? 'w-full md:w-3/5 lg:w-2/3' : 'w-full'
              )}
            >
              {isLoading || isSearching ? (
                <div className="flex justify-center items-center py-10">
                  <Loader2 className="h-12 w-12 animate-spin text-primary" />
                </div>
              ) : (
                <>
                  <TabsContent value="map">
                    <DestinationMap
                      ref={mapRef}
                      businesses={filteredBusinesses}
                      center={destinationCoordinates}
                      onSelectBusiness={handleSelectBusiness}
                      selectedBusinessId={selectedBusiness?.id}
                    />
                    {activeCategories.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Pin Legend:</span>
                        {activeCategories.map((cat) => (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() =>
                              setSelectedCategory((prev) =>
                                prev === cat.name ? 'all' : cat.name
                              )
                            }
                            className={cn(
                              'inline-flex items-center gap-1.5 capitalize hover:text-foreground',
                              selectedCategory === cat.name && 'font-semibold text-foreground underline'
                            )}
                          >
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: cat.pinColor || '#FF5733' }}
                            />
                            {cat.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                  <TabsContent value="card">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredBusinesses.length > 0 ? (
                        filteredBusinesses.map((business) => (
                          <BusinessCard
                            key={business.id}
                            business={business}
                            onSelect={handleSelectBusiness}
                            isSelected={selectedBusiness?.id === business.id}
                            isFavorite={isFavorite(business.id)}
                            onToggleFavorite={() => toggleFavorite(business.id)}
                            distanceLabel={getDistanceLabel(business.id)}
                          />
                        ))
                      ) : (
                        <p className="text-muted-foreground col-span-full text-center py-8">
                          No businesses found matching your filters.
                        </p>
                      )}
                    </div>
                  </TabsContent>
                  <TabsContent value="list">
                    <div className="space-y-2">
                      {filteredBusinesses.length > 0 ? (
                        filteredBusinesses.map((business) => (
                          <BusinessListItem
                            key={business.id}
                            business={business}
                            onSelect={handleSelectBusiness}
                            isSelected={selectedBusiness?.id === business.id}
                            isFavorite={isFavorite(business.id)}
                            onToggleFavorite={() => toggleFavorite(business.id)}
                            distanceLabel={getDistanceLabel(business.id)}
                          />
                        ))
                      ) : (
                        <p className="text-muted-foreground text-center py-8">
                          No businesses found matching your filters.
                        </p>
                      )}
                    </div>
                  </TabsContent>
                </>
              )}
            </div>
            {selectedBusiness && !isMobile && (
              <div className="hidden md:block md:w-2/5 lg:w-1/3 sticky top-24 h-[calc(100vh-7rem-env(safe-area-inset-bottom))] self-start">
                <BusinessDetailsPanel
                  business={selectedBusiness}
                  onClose={handleCloseDetails}
                  isFavorite={isFavorite(selectedBusiness.id)}
                  onToggleFavorite={() => toggleFavorite(selectedBusiness.id)}
                  distanceLabel={getDistanceLabel(selectedBusiness.id)}
                />
              </div>
            )}
          </div>
        </Tabs>
      </main>

      {selectedBusiness && isMobile && (
        <Sheet
          open={!!selectedBusiness && isMobile}
          onOpenChange={(isOpen) => {
            if (!isOpen) handleCloseDetails();
          }}
        >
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
                isFavorite={isFavorite(selectedBusiness.id)}
                onToggleFavorite={() => toggleFavorite(selectedBusiness.id)}
                distanceLabel={getDistanceLabel(selectedBusiness.id)}
              />
            </SheetContent>
          </SheetPortal>
        </Sheet>
      )}
    </div>
  );
}

export function DestinationPageClient(props: DestinationPageClientProps) {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <DestinationInner {...props} />
    </Suspense>
  );
}
