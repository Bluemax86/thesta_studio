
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
import type { Accommodation, AvailabilityData, AccommodationType } from '@/lib/types';
import { parseAccommodationRequest, type ParseAccommodationRequestOutput } from './parse-accommodation-request';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, getDoc, QueryConstraint, limit, orderBy } from 'firebase/firestore';
import { parseISO, format, addDays, eachDayOfInterval, isValid, getYear, getMonth } from 'date-fns';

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
 * A date is considered available if it's NOT explicitly marked as unavailable in Firestore.
 * @param accommodationId The ID of the accommodation.
 * @param startDate The start date of the range.
 * @param endDate The end date of the range.
 * @returns Promise<boolean> True if all days in the range are available, false otherwise.
 */
async function isDateRangeAvailable(accommodationId: string, startDate: Date, endDate: Date): Promise<boolean> {
  if (!isValid(startDate) || !isValid(endDate) || startDate.getTime() > endDate.getTime()) {
    console.error("Invalid dates provided to isDateRangeAvailable", { startDate, endDate });
    return false;
  }
  try {
    const datesToCheck = eachDayOfInterval({ start: startDate, end: endDate });
    if (datesToCheck.length === 0) return true;

    const availabilityDocsToFetch: Record<string, { year: number; month: number; daysInThisMonth: Set<string> }> = {};
    for (const date of datesToCheck) {
      const year = getYear(date);
      const month = getMonth(date) + 1; // date-fns month is 0-indexed, Firestore month 1-indexed
      const dayOfMonthStr = format(date, "dd");
      const docId = `${accommodationId}_${year}-${String(month).padStart(2, '0')}`;

      if (!availabilityDocsToFetch[docId]) {
        availabilityDocsToFetch[docId] = { year, month, daysInThisMonth: new Set() };
      }
      availabilityDocsToFetch[docId].daysInThisMonth.add(dayOfMonthStr);
    }

    const fetchedMonthlyData: Record<string, AvailabilityData | null> = {};
    for (const docId of Object.keys(availabilityDocsToFetch)) {
      const docSnap = await getDoc(doc(db, 'availability', docId));
      fetchedMonthlyData[docId] = docSnap.exists() ? (docSnap.data() as AvailabilityData) : null;
    }

    for (const docId in availabilityDocsToFetch) {
        const { daysInThisMonth } = availabilityDocsToFetch[docId];
        const monthData = fetchedMonthlyData[docId];

        if (!monthData) { // If monthData is null, means the doc doesn't exist, so all days in that month are available
            continue;
        }

        for (const dayStr of daysInThisMonth) {
            // If dayStr exists as a key in monthData.days, it's marked as unavailable
            if (monthData.days && monthData.days[dayStr]) {
                console.log(`Day ${dayStr} in ${docId} for ${accommodationId} is marked as: ${monthData.days[dayStr]}. Therefore, unavailable.`);
                return false;
            }
        }
    }
    return true; // All checked days were available
  } catch (error) {
    console.error(`Error in isDateRangeAvailable for ${accommodationId}:`, error);
    return false; // Treat errors as unavailability for safety
  }
}


const findAccommodationsGenkitFlow = ai.defineFlow(
  {
    name: 'findAccommodationsFlow',
    inputSchema: FindAccommodationsInputSchema,
    outputSchema: FindAccommodationsOutputSchema,
  },
  async (input) => {
    let parsedOutput: ParseAccommodationRequestOutput | null = null;

    if (input.query && input.query.trim() !== "") {
      console.log(`[findAccommodationsFlow] Non-empty query received: "${input.query}". Calling parseAccommodationRequest.`);
      parsedOutput = await parseAccommodationRequest({ request: input.query });
      console.log(`[findAccommodationsFlow] Parsed output: ${JSON.stringify(parsedOutput)}`);
    } else {
      console.log("[findAccommodationsFlow] Empty query received. Skipping AI parsing.");
    }

    const constraints: QueryConstraint[] = [];
    if (parsedOutput?.adults) {
      const totalGuests = (parsedOutput.adults || 0) + (parsedOutput.children || 0);
      if (totalGuests > 0) {
        constraints.push(where('maxGuests', '>=', totalGuests));
      }
    }

    // Add default ordering and limit
    constraints.push(orderBy('name'));
    constraints.push(limit(10));

    const accommodationsRef = collection(db, 'accommodations');
    const firestoreQuery = query(accommodationsRef, ...constraints);

    console.log('[findAccommodationsFlow] Executing Firestore query...');
    const querySnapshot = await getDocs(firestoreQuery);
    console.log(`[findAccommodationsFlow] Firestore query returned ${querySnapshot.docs.length} documents before date and amenity filtering.`);


    let results: Accommodation[] = querySnapshot.docs.map(docSnapshot => {
      const data = docSnapshot.data();
      const storedAmenitiesFromDb: Array<{ name: string }> = Array.isArray(data.amenities)
        ? data.amenities.map((item: any) => (typeof item === 'string' ? { name: item } : item))
        : [];

      return {
        id: docSnapshot.id,
        ownerId: data.ownerId || '',
        name: data.name,
        type: data.type as AccommodationType,
        location: data.location,
        pricePerNight: data.pricePerNight,
        rating: data.rating,
        reviewsCount: data.reviewsCount,
        maxGuests: data.maxGuests,
        title: data.title, 
        description: data.description, 
        thumbnailImage: data.thumbnailImage,
        images: data.images,
        amenities: storedAmenitiesFromDb,
      } as Accommodation;
    });

    // Date-based filtering
    if (parsedOutput?.startDate && parsedOutput?.endDate) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        const reqEnd = parseISO(parsedOutput.endDate);
        if (!isValid(reqStart) || !isValid(reqEnd) || isNaN(reqStart.getTime()) || isNaN(reqEnd.getTime())) {
            throw new Error("Invalid start or end date parsed.");
        }

        const dateFilteredAccommodations: Accommodation[] = [];
        for (const acc of results) {
          if (await isDateRangeAvailable(acc.id, reqStart, reqEnd)) {
            dateFilteredAccommodations.push(acc);
          }
        }
        results = dateFilteredAccommodations;
        console.log(`[findAccommodationsFlow] After date filtering: ${results.length} accommodations.`);
      } catch (e) {
        console.error("Error processing start/end date for availability:", e);
      }
    } else if (parsedOutput?.startDate && parsedOutput?.minDurationDays) {
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        if (!isValid(reqStart) || isNaN(reqStart.getTime())) {
            throw new Error("Invalid start date parsed for duration search.");
        }
        const minDuration = parsedOutput.minDurationDays;
        const maxDuration = parsedOutput.maxDurationDays || minDuration; 

        const dateFilteredAccommodations: Accommodation[] = [];
        for (const acc of results) {
          let foundSlot = false;
          for (let d = minDuration; d <= maxDuration; d++) {
            const potentialEndDate = addDays(reqStart, d - 1);
            if (await isDateRangeAvailable(acc.id, reqStart, potentialEndDate)) {
              foundSlot = true;
              break;
            }
          }
          if (foundSlot) {
            dateFilteredAccommodations.push(acc);
          }
        }
        results = dateFilteredAccommodations;
        console.log(`[findAccommodationsFlow] After duration-based date filtering: ${results.length} accommodations.`);
      } catch (e) {
        console.error("Error processing start date and duration for availability:", e);
      }
    }

    // Amenity-based filtering
    if (parsedOutput?.amenities && parsedOutput.amenities.length > 0) {
      const requestedAmenitiesLower = parsedOutput.amenities.map(a => a.toLowerCase());
      results = results.filter(acc => {
        const accommodationAmenitiesLower = acc.amenities.map(am => am.name.toLowerCase());
        return requestedAmenitiesLower.every(reqAm => accommodationAmenitiesLower.includes(reqAm));
      });
      console.log(`[findAccommodationsFlow] After amenity filtering for [${requestedAmenitiesLower.join(', ')}]: ${results.length} accommodations.`);
    }


    console.log(`[findAccommodationsFlow] Returning ${results.length} accommodations after all filtering.`);
    return { accommodations: results, parsedRequest: parsedOutput };
  }
);
