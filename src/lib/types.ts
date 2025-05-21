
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
  name:string;
  type: AccommodationType; // e.g., 'Cabin', 'Villa', 'Suite'
  location: string;
  pricePerNight: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  description: string; // Detailed description for details panel.
  thumbnailImage: string; // URL for list item
  images: string[]; // URLs for details panel gallery
  amenities: Array<{ name: string }>; // Stored as array of objects with name property in Firestore
}

// Structure for the 'availability' collection documents
// Document ID: {accommodationId}_{YYYY-MM} (e.g., "acco123_2025-07")
export interface AvailabilityData {
  accommodationId: string; // Foreign key to the accommodations collection document ID
  year: number;
  month: number; // 1-12
  days: {
    // Keys are two-digit day strings "01", "02", etc.
    // Values are "available", "booked", "maintenance", etc.
    // If a day is not present, it's considered unavailable.
    [day: string]: string;
  };
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin";
  createdAt: Timestamp; // Ensure this is Timestamp for Firestore serverTimestamp
}
