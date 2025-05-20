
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
  title: string; // Short description/title for list item (formerly description)
  description: string; // Detailed description for details panel (formerly longDescription)
  thumbnailImage: string; // URL for list item
  images: string[]; // URLs for details panel gallery
  amenities: Amenity[];
  availability?: { startDate: string; endDate: string }[]; // Optional: for more complex availability logic
}

export interface ParsedAccommodationRequest {
  adults?: number;
  children?: number;
  startDate?: string;
  endDate?: string;
  minDurationDays?: number;
  maxDurationDays?: number;
  [key: string]: any; // Allow other properties
}
