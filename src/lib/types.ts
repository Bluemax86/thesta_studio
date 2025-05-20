
import type { LucideIcon } from 'lucide-react';

export interface Amenity {
  name: string;
  icon: LucideIcon;
}

export interface Accommodation {
  id: string;
  name: string;
  type: string; // e.g., 'Cabin', 'Villa', 'Suite'
  location: string;
  pricePerNight: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  title: string; // Short description/title for list item
  description: string; // Detailed description for details panel
  thumbnailImage: string; // URL for list item
  images: string[]; // URLs for details panel gallery
  amenities: Amenity[];
  // The 'availability' field has been removed from here.
  // It will now be managed in a separate 'availability' collection.
}

export interface ParsedAccommodationRequest {
  adults?: number;
  children?: number;
  startDate?: string; // ISO 8601 format (YYYY-MM-DD)
  endDate?: string;   // ISO 8601 format (YYYY-MM-DD)
  minDurationDays?: number;
  maxDurationDays?: number;
  [key: string]: any; // Allow other properties
}

// Structure for the 'availability' collection documents
export interface AvailabilityData {
  accommodationId: string;
  year: number;
  month: number; // 1-12
  days: {
    [day: string]: "available" | "booked" | "maintenance" | string; // day is "01", "02", etc.
  };
}
