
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
  bedrooms: number; // New field
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  title: string; // Short description or tagline
  description: string; // Longer description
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

export type PriceAdjustmentType = "fixed" | "percentage";

export interface PriceAdjustment {
  type: PriceAdjustmentType;
  value: number;
}

export interface PriceOverrideData {
  accommodationId: string;
  ownerId: string;
  year: number;
  month: number; // 1-12
  priceAdjustments: { // days of the month e.g. "01", "15", "31"
    [day: string]: PriceAdjustment; // Stores an object with type and value
  };
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin";
  createdAt: Timestamp;
}
