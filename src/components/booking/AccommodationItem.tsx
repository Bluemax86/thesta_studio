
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

  if (!url || typeof url !== 'string' || url.trim() === "") {
    return { src: DEFAULT_IMAGE_SRC, hint: DEFAULT_HINT, isPlaceholder: true };
  }

  let src = url;
  let hint = DEFAULT_HINT;
  let isPlaceholder = false;

  try {
    const urlObj = new URL(url);
    src = urlObj.origin + urlObj.pathname; // Clean URL without query params for src
    const hintParam = urlObj.searchParams.get('data-ai-hint');
    if (hintParam) {
      hint = hintParam.split(' ').slice(0, 2).join(' ');
      isPlaceholder = true; // Assume URLs with data-ai-hint are placeholders
    } else if (!url.includes('firebasestorage.googleapis.com')) {
        // If it's not firebase storage and has no hint, it might be another placeholder type
        isPlaceholder = true;
    }
  } catch (e) {
    // If URL parsing fails, it might be a relative path or malformed.
    // Or it's a firebase storage URL without query params.
    if (!url.includes('firebasestorage.googleapis.com') && !url.startsWith('blob:')) {
      isPlaceholder = true;
      // For robustness, if it's not a known type and parsing failed, use default.
      // However, if it's a simple string path (which it shouldn't be here), we might want to keep it.
      // For now, let's assume it's a full URL or a known placeholder pattern.
    }
     // if it's a firebase URL, src remains url, hint remains default.
  }
  return { src, hint, isPlaceholder };
};


export function AccommodationItem({ accommodation, onSelect, isSelected }: AccommodationItemProps) {
  const { src: thumbnailUrl, hint: aiHint } = parseImageForDisplay(accommodation.thumbnailImage);
  const isFirebaseStorageUrl = accommodation.thumbnailImage?.includes('firebasestorage.googleapis.com');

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
          <Image
            src={thumbnailUrl}
            alt={accommodation.name}
            layout="fill"
            objectFit="cover"
            className="rounded-t-lg md:rounded-l-lg md:rounded-t-none"
            data-ai-hint={aiHint}
            unoptimized={isFirebaseStorageUrl} // Add unoptimized for Firebase Storage URLs
          />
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
