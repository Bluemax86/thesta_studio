
import Image from "next/image";
import type { Accommodation } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Star, Users, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccommodationItemProps {
  accommodation: Accommodation;
  onSelect: (accommodation: Accommodation) => void;
  isSelected: boolean;
}

// Helper to parse image URL for src and data-ai-hint
const parseImageForDisplay = (url?: string) => {
  const DEFAULT_IMAGE_SRC = "https://placehold.co/300x200.png";
  const DEFAULT_HINT = "accommodation thumbnail";
  let isFirebaseStorageUrl = false;

  if (!url || typeof url !== 'string' || url.trim() === "") {
    return { src: DEFAULT_IMAGE_SRC, hint: DEFAULT_HINT, isFirebaseStorageUrl, originalUrl: DEFAULT_IMAGE_SRC };
  }

  isFirebaseStorageUrl = url.includes('firebasestorage.googleapis.com');
  let displaySrc = url;
  let hint = DEFAULT_HINT;

  if (isFirebaseStorageUrl) {
    // For Firebase URLs, we will use the original URL if unoptimized is true,
    // as the token might be needed.
    // The hint will be a default one as Firebase URLs don't typically embed hints.
    hint = "resort image"; // Or a more generic hint
  } else {
    // For non-Firebase URLs (likely placeholders), try to parse and clean.
    try {
      const urlObj = new URL(url);
      displaySrc = urlObj.origin + urlObj.pathname; // Clean URL without query params for src
      const hintParam = urlObj.searchParams.get('data-ai-hint');
      if (hintParam) {
        hint = hintParam.split(' ').slice(0, 2).join(' ');
      }
    } catch (e) {
      // If URL parsing fails (e.g., it's not a full URL like placehold.co), use the url as is.
      // This case should be rare if data is clean.
      displaySrc = url;
    }
  }
  return { src: displaySrc, hint, isFirebaseStorageUrl, originalUrl: url };
};


export function AccommodationItem({ accommodation, onSelect, isSelected }: AccommodationItemProps) {
  const { 
    src: displaySrc, 
    hint: aiHint, 
    isFirebaseStorageUrl, 
    originalUrl 
  } = parseImageForDisplay(accommodation.thumbnailImage);

  // Use originalUrl for Firebase if unoptimized, otherwise use the potentially cleaned displaySrc
  const imageSrcForTag = isFirebaseStorageUrl ? originalUrl : displaySrc;
  
  // console.log(`[AccommodationItem] For ${accommodation.name}, Thumbnail: ${accommodation.thumbnailImage}, Using src: ${imageSrcForTag}, isFirebase: ${isFirebaseStorageUrl}`);

  return (
    <Card
      className={cn(
        "overflow-hidden shadow-lg hover:shadow-xl transition-shadow duration-300 cursor-pointer w-full",
        isSelected ? "ring-2 ring-primary border-primary" : "border-border"
      )}
      onClick={() => onSelect(accommodation)}
      data-ai-hint="accommodation item"
    >
      <CardContent className="p-0 md:flex">
        <div className="md:w-1/3 relative h-48 md:h-auto">
          {imageSrcForTag && (
            <Image
              src={imageSrcForTag}
              alt={accommodation.name}
              layout="fill"
              objectFit="cover"
              className="rounded-t-lg md:rounded-l-lg md:rounded-t-none"
              data-ai-hint={aiHint}
              unoptimized={isFirebaseStorageUrl} 
            />
          )}
        </div>
        <div className="md:w-2/3 p-4 md:p-6 space-y-3">
          <h3 className="text-xl font-semibold text-primary-foreground hover:text-primary">{accommodation.name}</h3>
          <div className="flex items-center text-sm text-muted-foreground gap-4">
            <div className="flex items-center gap-1">
              <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
              <span>{accommodation.rating} ({accommodation.reviewsCount} reviews)</span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              <span>{accommodation.maxGuests} Guests</span>
            </div>
          </div>
          <div className="flex items-center text-sm text-muted-foreground">
            <MapPin className="w-4 h-4 mr-1" />
            <span>{accommodation.location} - {accommodation.type}</span>
          </div>
          <div className="flex items-center justify-between pt-2">
            <p className="text-lg font-semibold text-accent">
              ${accommodation.pricePerNight} <span className="text-sm font-normal text-muted-foreground">/ night</span>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
