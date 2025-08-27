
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
  resortId?: string; // Added resortId as optional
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
    [day: string]: string; // e.g., "01": "unavailable", "15": "maintenance"
  };
}

export type PriceAdjustmentType = "fixed" | "percentage";

export interface PriceAdjustment {
  type: PriceAdjustmentType;
  value: number; // Positive for increase, negative for decrease
}

export interface PriceOverrideData {
  accommodationId: string;
  ownerId: string;
  year: number;
  month: number; // 1-12
  priceAdjustments: {
    [day: string]: PriceAdjustment; // e.g., "01": { type: "fixed", value: 20 }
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
  id: string; 
  ownerId: string;
  name: string;
  numberOfUnits: number;
  constructionDate?: string;
  logoUrl?: string;
  tagline?: string;
  bannerImageUrl?: string; 
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

export interface BusinessContactInfo {
    email?: string;
    facebook?: string;
    phone?: string;
    whatsapp?: string;
    coordinates?: string;
}

export interface Business {
    id: string; // Firestore document ID
    ownerId: string;
    name: string;
    description: string;
    place: string; // e.g., "Caye Caulker"
    type: string[]; // e.g., ["accommodations", "resort"]
    imageUrls: string[];
    hoursOfOperation?: number[];
    contactInfo?: BusinessContactInfo[];
}

export interface Place {
  id: string;
  place: string;
  imageUrl: string;
}

export interface BusinessType {
  id: string;
  title: string;
  color: string;
}
