import type { Accommodation } from "@/lib/types";
import { AccommodationItem } from "./AccommodationItem";
import { Skeleton } from "@/components/ui/skeleton";

interface AccommodationListingsProps {
  accommodations: Accommodation[];
  onSelectAccommodation: (accommodation: Accommodation) => void;
  selectedAccommodationId?: string | null;
  isLoading: boolean;
}

function AccommodationSkeleton() {
  return (
    <div className="flex flex-col md:flex-row gap-4 p-4 border rounded-lg shadow-md w-full">
      <Skeleton className="h-48 md:h-auto md:w-1/3 rounded-lg" />
      <div className="md:w-2/3 space-y-3">
        <Skeleton className="h-6 w-3/4 rounded" />
        <Skeleton className="h-4 w-1/2 rounded" />
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-4 w-5/6 rounded" />
        <div className="flex justify-between items-center pt-2">
          <Skeleton className="h-8 w-1/4 rounded" />
          <Skeleton className="h-8 w-1/4 rounded" />
        </div>
      </div>
    </div>
  );
}

export function AccommodationListings({
  accommodations,
  onSelectAccommodation,
  selectedAccommodationId,
  isLoading,
}: AccommodationListingsProps) {
  if (isLoading) {
    return (
      <div className="space-y-6">
        {[...Array(3)].map((_, index) => (
          <AccommodationSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (accommodations.length === 0) {
    return (
      <div className="text-center py-10">
        <p className="text-xl text-muted-foreground">No accommodations found matching your criteria.</p>
        <p className="text-sm text-muted-foreground">Try adjusting your search or dates.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {accommodations.map((acc) => (
        <AccommodationItem
          key={acc.id}
          accommodation={acc}
          onSelect={onSelectAccommodation}
          isSelected={acc.id === selectedAccommodationId}
        />
      ))}
    </div>
  );
}
