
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
  bedrooms: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  description: string; // Longer description (formerly longDescription)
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
    [day: string]: string; // status e.g. "unavailable", "maintenance", "booked"
  };
}

export type PriceAdjustmentType = "fixed" | "percentage";

export interface PriceAdjustment {
  type: PriceAdjustmentType;
  value: number; // For fixed, it's the amount; for percentage, it's the percent (e.g., 10 for 10%)
}

export interface PriceOverrideData {
  accommodationId: string;
  ownerId: string;
  year: number;
  month: number; // 1-12
  priceAdjustments: { // days of the month e.g. "01", "15", "31"
    [day: string]: PriceAdjustment;
  };
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin";
  createdAt: Timestamp;
}

export interface Resort {
  id?: string; // Firestore document ID will be this
  ownerId: string; // UID of the admin user who owns/created this resort
  name: string;
  numberOfUnits: number;
  constructionDate?: string; // e.g., "2020-05-15" or just year "2020"
  logoUrl?: string; // URL to the logo image in Firebase Storage
  tagline?: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}
