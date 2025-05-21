
'use server';
/**
 * @fileOverview Finds accommodations based on a natural language query,
 * parsing the query and then searching Firestore, including detailed availability checks.
 *
 * - findAccommodations - Main function to call.
 * - FindAccommodationsInput - Input type.
 * - FindAccommodationsOutput - Output type.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { Accommodation, AvailabilityData, AccommodationType } from '@/lib/types'; // Added AccommodationType
import { parseAccommodationRequest, type ParseAccommodationRequestOutput } from './parse-accommodation-request';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, getDoc, QueryConstraint } from 'firebase/firestore';
import { mapStoredAmenities } from '@/lib/amenity-icons';
import { parseISO, format, addDays, eachDayOfInterval, isValid } from 'date-fns';

// Define Schemas
const FindAccommodationsInputSchema = z.object({
  query: z.string().describe('The natural language query for accommodations.'),
});
export type FindAccommodationsInput = z.infer<typeof FindAccommodationsInputSchema>;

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

/**
 * Checks if a given date range is available for a specific accommodation.
 * @param accommodationId The ID of the accommodation.
 * @param startDate The start date of the range.
 * @param endDate The end date of the range.
 * @returns Promise<boolean> True if all days in the range are available, false otherwise.
 */
async function isDateRangeAvailable(accommodationId: string, startDate: Date, endDate: Date): Promise<boolean> {
  if (!isValid(startDate) || !isValid(endDate) || isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    console.error("Invalid dates provided to isDateRangeAvailable", { startDate, endDate });
    return false;
  }
  try {
    const datesToCheck = eachDayOfInterval({ start: startDate, end: endDate });
    if (datesToCheck.length === 0) return true; // Or false, depending on desired behavior for single-day duration

    const availabilityDocsToFetch: Record<string, { year: number; month: number }> = {};
    for (const date of datesToCheck) {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth() + 1; // date-fns month is 0-indexed, Firestore month 1-indexed
      const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
      availabilityDocsToFetch[docId] = { year, month };
    }

    const fetchedDocs: Record<string, AvailabilityData | null> = {};
    for (const docId in availabilityDocsToFetch) {
      const docSnap = await getDoc(doc(db, 'availability', docId));
      fetchedDocs[docId] = docSnap.exists() ? (docSnap.data() as AvailabilityData) : null;
    }

    for (const date of datesToCheck) {
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth() + 1;
      const dayOfMonth = String(date.getUTCDate()).padStart(2, '0');
      const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;
      
      const availabilityDocData = fetchedDocs[docId];
      if (!availabilityDocData || !availabilityDocData.days || availabilityDocData.days[dayOfMonth] !== 'available') {
        return false; // Day not found in 'days' map or not 'available'
      }
    }
    return true;
  } catch (error) {
    console.error("Error in isDateRangeAvailable:", error);
    return false;
  }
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

    const accommodationsRef = collection(db, 'accommodations');
    const firestoreQuery = constraints.length > 0 ? query(accommodationsRef, ...constraints) : query(accommodationsRef);
    const querySnapshot = await getDocs(firestoreQuery);

    let results: Accommodation[] = querySnapshot.docs.map(docSnapshot => {
      const data = docSnapshot.data();
      const storedAmenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
        ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
        : [];
      
      return {
        id: docSnapshot.id,
        name: data.name,
        type: data.type as AccommodationType, // Cast to AccommodationType
        location: data.location,
        pricePerNight: data.pricePerNight,
        rating: data.rating,
        reviewsCount: data.reviewsCount,
        maxGuests: data.maxGuests,
        description: data.description,
        thumbnailImage: data.thumbnailImage,
        images: data.images,
        amenities: mapStoredAmenities(storedAmenitiesFromDb),
      } as Accommodation; // Accommodation type will now enforce correct fields
    });

    // Date-based filtering using the new availability collection
    if (parsedOutput.startDate && parsedOutput.endDate) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        const reqEnd = parseISO(parsedOutput.endDate);
        if (!isValid(reqStart) || !isValid(reqEnd) || isNaN(reqStart.getTime()) || isNaN(reqEnd.getTime())) {
            throw new Error("Invalid start or end date parsed.");
        }

        const availableAccommodations: Accommodation[] = [];
        for (const acc of results) {
          if (await isDateRangeAvailable(acc.id, reqStart, reqEnd)) {
            availableAccommodations.push(acc);
          }
        }
        results = availableAccommodations;
      } catch (e) {
        console.error("Error processing start/end date for availability:", e);
        // Potentially return an error or empty results if dates are crucial
      }
    } else if (parsedOutput.startDate && parsedOutput.minDurationDays) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        if (!isValid(reqStart) || isNaN(reqStart.getTime())) {
            throw new Error("Invalid start date parsed for duration search.");
        }
        const minDuration = parsedOutput.minDurationDays;
        const maxDuration = parsedOutput.maxDurationDays || minDuration;

        const availableAccommodations: Accommodation[] = [];
        for (const acc of results) {
          let foundSlot = false;
          for (let d = minDuration; d <= maxDuration; d++) {
            const potentialEndDate = addDays(reqStart, d - 1); // d-1 because duration includes start day
            if (await isDateRangeAvailable(acc.id, reqStart, potentialEndDate)) {
              foundSlot = true;
              break;
            }
          }
          if (foundSlot) {
            availableAccommodations.push(acc);
          }
        }
        results = availableAccommodations;
      } catch (e) {
        console.error("Error processing start date and duration for availability:", e);
      }
    }
    return { accommodations: results, parsedRequest: parsedOutput };
  }
);
