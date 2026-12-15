
import type { Timestamp, FieldValue } from 'firebase/firestore';
import { z } from "zod";

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName: string;
  role: "customer" | "admin" | "superuser";
  tier: "standard" | "premium";
  createdAt: Timestamp;
  verified: boolean; // New field for admin verification
}

export interface BusinessContactInfo {
    type: string; // e.g., "email", "phone", "whatsapp", "facebook", "coordinates"
    value: string;
}

export interface DailyHours {
    enabled: boolean;
    start: string;
    end: string;
}

export interface HoursOfOperation {
    mode: 'daily' | 'appointment' | 'open_door' | 'variable' | 'closed' | 'checkIn';
    days: {
        monday: DailyHours;
        tuesday: DailyHours;
        wednesday: DailyHours;
        thursday: DailyHours;
        friday: DailyHours;
        saturday: DailyHours;
        sunday: DailyHours;
    };
    checkInTime?: string;
}

export interface ClaimRequest {
    userId: string;
    userEmail: string;
    timestamp: Timestamp | FieldValue;
    businessId: string;
    businessName: string;
    businessPlaceName: string;
}


export interface Business {
    id: string; // Firestore document ID
    ownerId: string;
    name: string;
    description: string;
    placeId: string; // ID from "places" collection
    placeName: string; // e.g., "Caye Caulker"
    type: string[]; // e.g., ["restaurant", "bar"]
    imageUrls: string[];
    audioUrl?: string;
    videoUrl?: string;
    hoursOfOperation?: HoursOfOperation;
    contactInfo: BusinessContactInfo[];
    claimed?: boolean;
    pinColor?: string; // For map display
    verified?: boolean;
    verifiedAt?: Timestamp | FieldValue | string;
    active?: boolean;
    lastUpdated?: Timestamp | FieldValue | string;
}

export interface Place {
  id: string;
  place: string;
  imageUrl: string;
  coordinates?: string;
  active?: boolean;
}

export interface BusinessType {
  id: string; // This will correspond to the 'name' field in the systemVariables doc, e.g., "restaurant"
  // The following fields are from the old structure and are no longer directly used in the new form logic.
  // This type definition could be simplified or removed if it's no longer used elsewhere.
  title?: string;
  color?: string;
}

export interface StagedImageItem {
  id: string;
  previewUrl: string;
  file?: File;
  isNew: boolean;
  originalUrl?: string;
}

// Schemas for parse-business-voice-flow
const DaySchema = z.object({
  open: z.string().describe("Opening time in HH:MM format (e.g., '09:00'). Leave empty if closed."),
  close: z.string().describe("Closing time in HH:MM format (e.g., '17:00'). Leave empty if closed."),
  enabled: z.boolean().describe("Set to false if the business is closed on this day."),
});

const ContactInfoSchema = z.object({
  type: z.string().describe("The type of contact method. Should be one of: 'phone', 'email', 'whatsapp', 'website', 'facebook', 'coordinates'."),
  value: z.string().describe("The contact detail (e.g., a phone number, email address, URL)."),
});

export const ParseBusinessInfoOutputSchema = z.object({
  name: z.string().optional().describe("The name of the business."),
  description: z.string().optional().describe("A brief description of the business."),
  contactInfo: z.array(ContactInfoSchema).optional().describe("A list of contact methods."),
  hoursOfOperation: z.object({
    mode: z.enum(['daily', 'appointment', 'open_door', 'variable', 'closed', 'checkIn']).optional(),
    days: z.object({
        monday: DaySchema.optional(),
        tuesday: DaySchema.optional(),
        wednesday: DaySchema.optional(),
        thursday: DaySchema.optional(),
        friday: DaySchema.optional(),
        saturday: DaySchema.optional(),
        sunday: DaySchema.optional(),
    }).optional(),
    checkInTime: z.string().optional().describe("The check-in time in HH:MM format (e.g., '15:00').")
  }).optional().describe("The hours of operation for each day of the week."),
});
export type ParseBusinessInfoOutput = z.infer<typeof ParseBusinessInfoOutputSchema>;


export const ParseBusinessInfoInputSchema = z.object({
  audioDataUri: z
    .string()
    .describe(
      "A recording of a user speaking, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'"
    ),
});
export type ParseBusinessInfoInput = z.infer<typeof ParseBusinessInfoInputSchema>;
