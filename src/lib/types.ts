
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
  ownerId: string;
  name:string;
  type: AccommodationType;
  location: string;
  pricePerNight: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  description: string;
  thumbnailImage: string;
  images: string[];
  amenities: Array<{ name: string }>;
}

export interface AvailabilityData {
  accommodationId: string;
  ownerId: string;
  year: number;
  month: number; // 1-12
  days: { // days of the month e.g. "01", "15", "31"
    [day: string]: string; // status e.g. "unavailable", "maintenance"
  };
}

export interface PriceOverrideData {
  accommodationId: string;
  ownerId: string;
  year: number;
  month: number; // 1-12
  priceAdjustments: { // days of the month e.g. "01", "15", "31"
    [day: string]: number; // adjustment amount e.g. 20, -10
  };
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin";
  createdAt: Timestamp;
}

