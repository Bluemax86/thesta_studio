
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
  days: {
    [day: string]: string;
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
  priceAdjustments: {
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
  id?: string; // Firestore document ID will be ownerId, this field is for consistency if needed
  ownerId: string;
  name: string;
  numberOfUnits: number;
  constructionDate?: string;
  logoUrl?: string;
  tagline?: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}
