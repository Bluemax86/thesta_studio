
import type { LucideIcon } from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';

export interface Amenity {
  name: string;
  icon: LucideIcon;
}

export const ACCOMMODATION_TYPES = ["Villa", "Cabin", "Cottage", "Condo", "Suite"] as const;
export type AccommodationType = typeof ACCOMMODATION_TYPES[number];

export interface Accommodation {
  id: string;
  ownerId: string; // New field for admin ownership
  name:string;
  type: AccommodationType;
  location: string;
  pricePerNight: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  description: string; // Detailed description
  thumbnailImage: string;
  images: string[];
  amenities: Array<{ name: string }>;
}

export interface AvailabilityData {
  accommodationId: string;
  ownerId: string; // New field for admin ownership
  year: number;
  month: number; // 1-12
  days: {
    [day: string]: string;
  };
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin";
  createdAt: Timestamp;
}
