
import type { LucideIcon } from 'lucide-react';

export interface Amenity {
  name: string;
  icon: LucideIcon;
}

export interface Accommodation {
  id: string;
  name:string;
  type: string; // e.g., 'Cabin', 'Villa', 'Suite'
  location: string;
  pricePerNight: number;
  rating: number;
  reviewsCount: number;
  maxGuests: number;
  title: string; // Short description/title for list item. Was 'description'
  description: string; // Detailed description for details panel. Was 'longDescription'
  thumbnailImage: string; // URL for list item
  images: string[]; // URLs for details panel gallery
  amenities: Array<{ name: string }>; // Stored as array of objects with name property in Firestore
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
  createdAt: Date; // Or Firestore Timestamp
}
