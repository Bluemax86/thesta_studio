
'use server';
/**
 * @fileOverview Finds accommodations based on a natural language query,
 * parsing the query and then searching Firestore.
 *
 * - findAccommodations - Main function to call.
 * - FindAccommodationsInput - Input type.
 * - FindAccommodationsOutput - Output type.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { Accommodation } from '@/lib/types';
import { parseAccommodationRequest, type ParseAccommodationRequestOutput } from './parse-accommodation-request';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, QueryConstraint } from 'firebase/firestore';
import { mapStoredAmenities } from '@/lib/amenity-icons';
import { parseISO, isAfter, isEqual, isBefore, addDays } from 'date-fns';


// Define Schemas
const FindAccommodationsInputSchema = z.object({
  query: z.string().describe('The natural language query for accommodations.'),
});
export type FindAccommodationsInput = z.infer<typeof FindAccommodationsInputSchema>;

// Using z.custom for complex types like Accommodation and ParseAccommodationRequestOutput in Zod schemas for Genkit
const AccommodationSchema = z.custom<Accommodation>();
const ParseAccommodationRequestOutputSchemaForFlow = z.custom<ParseAccommodationRequestOutput>();

const FindAccommodationsOutputSchema = z.object({
  accommodations: z.array(AccommodationSchema),
  parsedRequest: ParseAccommodationRequestOutputSchemaForFlow.nullable(),
});
export type FindAccommodationsOutput = z.infer<typeof FindAccommodationsOutputSchema>;


// Main exported function
export async function findAccommodations(input: FindAccommodationsInput): Promise<FindAccommodationsOutput> {
  return findAccommodationsGenkitFlow(input);
}

const findAccommodationsGenkitFlow = ai.defineFlow(
  {
    name: 'findAccommodationsFlow',
    inputSchema: FindAccommodationsInputSchema,
    outputSchema: FindAccommodationsOutputSchema,
  },
  async (input) => {
    const parsedOutput = await parseAccommodationRequest({ request: input.query });

    const constraints: QueryConstraint[] = [];
    if (parsedOutput.adults) {
      const totalGuests = (parsedOutput.adults || 0) + (parsedOutput.children || 0);
      if (totalGuests > 0) {
        constraints.push(where('maxGuests', '>=', totalGuests));
      }
    }
    // Example: if type is parsed, you could add:
    // if (parsedOutput.type) {
    //   constraints.push(where('type', '==', parsedOutput.type));
    // }

    const accommodationsRef = collection(db, 'accommodations');
    const firestoreQuery = constraints.length > 0 ? query(accommodationsRef, ...constraints) : query(accommodationsRef);

    const querySnapshot = await getDocs(firestoreQuery);

    let results: Accommodation[] = querySnapshot.docs.map(doc => {
      const data = doc.data();
      // Firestore stores amenities as an array of objects like { name: "WiFi" }
      // or potentially as an array of strings if simplified further.
      // mapStoredAmenities expects Array<{ name: string }>
      const storedAmenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
        ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
        : [];
      
      return {
        id: doc.id,
        name: data.name,
        type: data.type,
        location: data.location,
        pricePerNight: data.pricePerNight,
        rating: data.rating,
        reviewsCount: data.reviewsCount,
        maxGuests: data.maxGuests,
        description: data.description,
        longDescription: data.longDescription,
        thumbnailImage: data.thumbnailImage,
        images: data.images,
        amenities: mapStoredAmenities(storedAmenitiesFromDb),
        availability: data.availability,
      } as Accommodation; // Cast as Accommodation, ensure all fields match
    });

    // Post-Firestore TypeScript filtering for dates and duration
    if (parsedOutput.startDate && parsedOutput.endDate) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        const reqEnd = parseISO(parsedOutput.endDate);

        results = results.filter(acc => {
          if (!acc.availability || acc.availability.length === 0) return false;
          return acc.availability.some(slot => {
            const slotStart = parseISO(slot.startDate);
            const slotEnd = parseISO(slot.endDate);
            return (isAfter(reqStart, slotStart) || isEqual(reqStart, slotStart)) &&
                   (isBefore(reqEnd, slotEnd) || isEqual(reqEnd, slotEnd));
          });
        });
      } catch (e) {
        console.error("Error parsing dates for filtering:", e);
        // Decide how to handle: return unfiltered, or empty, or throw?
        // For now, might return results filtered by non-date criteria if dates are invalid.
      }
    } else if (parsedOutput.startDate && parsedOutput.minDurationDays) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        // Use minDurationDays for start, maxDurationDays for end of range if available
        const minDuration = parsedOutput.minDurationDays;
        // If maxDurationDays is not parsed, we can assume it's at least minDurationDays
        const maxDuration = parsedOutput.maxDurationDays || minDuration;


        results = results.filter(acc => {
            if (!acc.availability || acc.availability.length === 0) return false;
            return acc.availability.some(slot => {
                const slotStart = parseISO(slot.startDate);
                const slotEnd = parseISO(slot.endDate);

                // The stay must start on or after the requested start date
                // and also on or after the slot's start date.
                const effectiveSearchStart = isAfter(reqStart, slotStart) ? reqStart : slotStart;

                // Iterate from minDuration to maxDuration
                for (let d = minDuration; d <= maxDuration; d++) {
                    const potentialEndDate = addDays(effectiveSearchStart, d - 1); // -1 because duration includes start day

                    // Check if this potential stay [effectiveSearchStart, potentialEndDate] fits within the [slotStart, slotEnd]
                    if ((isAfter(effectiveSearchStart, slotStart) || isEqual(effectiveSearchStart, slotStart)) &&
                        (isBefore(potentialEndDate, slotEnd) || isEqual(potentialEndDate, slotEnd))) {
                        return true; // Found a valid stay of duration d
                    }
                }
                return false; // No valid stay of required duration found in this slot
            });
        });
      } catch (e) {
          console.error("Error parsing start date or duration for filtering:", e);
      }
    }
    return { accommodations: results, parsedRequest: parsedOutput };
  }
);
