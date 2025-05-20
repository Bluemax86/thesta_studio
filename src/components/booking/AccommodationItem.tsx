import Image from "next/image";
import type { Accommodation } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Star, Users, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccommodationItemProps {
  accommodation: Accommodation;
  onSelect: (accommodation: Accommodation) => void;
  isSelected: boolean;
}

export function AccommodationItem({ accommodation, onSelect, isSelected }: AccommodationItemProps) {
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
            src={accommodation.thumbnailImage}
            alt={accommodation.name}
            layout="fill"
            objectFit="cover"
            className="rounded-t-lg md:rounded-l-lg md:rounded-t-none"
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
          <p className="text-sm text-foreground line-clamp-2">{accommodation.description}</p>
          <div className="flex items-center text-sm text-muted-foreground">
            <MapPin className="w-4 h-4 mr-1" />
            <span>{accommodation.location} - {accommodation.type}</span>
          </div>
          <div className="flex items-center justify-between pt-2">
            <p className="text-lg font-semibold text-primary">
              ${accommodation.pricePerNight} <span className="text-sm font-normal text-muted-foreground">/ night</span>
            </p>
            <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onSelect(accommodation); }}>
              View Details
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
