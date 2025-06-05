
import Image from "next/image";
import type { Accommodation } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Star, Users, MapPin, BedDouble } from "lucide-react"; // Added BedDouble
import { cn } from "@/lib/utils";

interface AccommodationItemProps {
  accommodation: Accommodation;
  onSelect: (accommodation: Accommodation) => void;
  isSelected: boolean;
}

const parseImageForDisplay = (url?: string) => {
  const DEFAULT_IMAGE_SRC = "https://placehold.co/300x200.png?data-ai-hint=accommodation thumbnail";
  let hint = "accommodation thumbnail";
  let isFirebaseStorageUrl = false;
  let originalUrlInput = url; 
  let displaySrc = DEFAULT_IMAGE_SRC;

  if (!url || typeof url !== 'string' || url.trim() === "") {
    return { src: displaySrc, hint, isFirebaseStorageUrl, originalUrl: displaySrc };
  }
  
  originalUrlInput = url;
  isFirebaseStorageUrl = url.includes('firebasestorage.googleapis.com');

  if (isFirebaseStorageUrl) {
    hint = "resort image";
    displaySrc = originalUrlInput; 
  } else {
    try {
      const urlObj = new URL(url);
      displaySrc = urlObj.origin + urlObj.pathname; 
      const hintParam = urlObj.searchParams.get('data-ai-hint');
      if (hintParam) {
        hint = hintParam.split(' ').slice(0, 2).join(' ');
      }
    } catch (e) {
      displaySrc = originalUrlInput; 
    }
  }
  return { src: displaySrc, hint, isFirebaseStorageUrl, originalUrl: originalUrlInput };
};


export function AccommodationItem({ accommodation, onSelect, isSelected }: AccommodationItemProps) {
  const { 
    src: displaySrc, 
    hint: aiHint, 
    isFirebaseStorageUrl, 
    originalUrl 
  } = parseImageForDisplay(accommodation.thumbnailImage);

  const imageSrcForTag = isFirebaseStorageUrl ? originalUrl : displaySrc;
  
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
              fill // Changed from layout="fill"
              style={{ objectFit: "cover" }} // Added style for objectFit
              className="rounded-t-lg md:rounded-l-lg md:rounded-t-none"
              data-ai-hint={aiHint}
              unoptimized={isFirebaseStorageUrl} 
            />
          )}
        </div>
        <div className="md:w-2/3 p-4 md:p-6 space-y-3">
          <h3 className="text-xl font-semibold text-primary-foreground hover:text-primary">{accommodation.name}</h3>
          <p className="text-sm text-muted-foreground">{accommodation.title}</p>
          <div className="flex items-center text-sm text-muted-foreground gap-x-4 gap-y-1 flex-wrap">
            <div className="flex items-center gap-1">
              <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
              <span>{accommodation.rating} ({accommodation.reviewsCount} reviews)</span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              <span>{accommodation.maxGuests} Guests</span>
            </div>
            <div className="flex items-center gap-1">
              <BedDouble className="w-4 h-4" />
              <span>{accommodation.bedrooms} Bedroom{accommodation.bedrooms === 1 ? '' : 's'}</span>
            </div>
          </div>
          <div className="flex items-center text-sm text-muted-foreground">
            <MapPin className="w-4 h-4 mr-1" />
            <span>{accommodation.location} - {accommodation.type}</span>
          </div>
          <div className="flex items-center justify-between pt-2">
            <p className="text-lg font-semibold text-primary">
              ${accommodation.pricePerNight} <span className="text-sm font-normal text-muted-foreground">/ night</span>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
