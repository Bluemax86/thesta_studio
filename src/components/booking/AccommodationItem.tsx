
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

// Helper to extract data-ai-hint from URL query parameters if present
const getAiHintFromUrl = (url: string): string | undefined => {
  try {
    const urlObj = new URL(url);
    return urlObj.searchParams.get('data-ai-hint') || undefined;
  } catch (e) {
    // Not a valid URL or no query params
    return undefined;
  }
};


export function AccommodationItem({ accommodation, onSelect, isSelected }: AccommodationItemProps) {
  const thumbnailUrl = accommodation.thumbnailImage.split('?')[0]; // Use base URL for src
  const aiHint = getAiHintFromUrl(accommodation.thumbnailImage) || 'accommodation thumbnail';

  return (
    <Card
      className={cn(
        "overflow-hidden shadow-lg hover:shadow-xl transition-shadow duration-300 cursor-pointer w-full",
        isSelected ? "ring-2 ring-primary border-primary" : "border-border"
      )}
      onClick={() => onSelect(accommodation)}
      data-ai-hint="accommodation item" // General hint for the card itself
    >
      <CardContent className="p-0 md:flex">
        <div className="md:w-1/3 relative h-48 md:h-auto">
          <Image
            src={thumbnailUrl}
            alt={accommodation.name}
            layout="fill"
            objectFit="cover"
            className="rounded-t-lg md:rounded-l-lg md:rounded-t-none"
            data-ai-hint={aiHint} // Specific hint for the image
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
