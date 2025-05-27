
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
    console.error(`[isDateRangeAvailable] Invalid dates provided for ${accommodationId}:`, { startDate, endDate });
    return false;
  }
  console.log(`[isDateRangeAvailable] Checking availability for ${accommodationId} from ${format(startDate, 'yyyy-MM-dd')} to ${format(endDate, 'yyyy-MM-dd')}`);

  try {
    const datesToCheck = eachDayOfInterval({ start: startDate, end: endDate });
    if (datesToCheck.length === 0) {
        console.log(`[isDateRangeAvailable] Empty date range for ${accommodationId}, returning true.`);
        return true;
    }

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
    console.log(`[isDateRangeAvailable] For ${accommodationId}, need to check docs:`, Object.keys(availabilityDocsToFetch));

    const fetchedMonthlyData: Record<string, AvailabilityData | null> = {};
    for (const docId of Object.keys(availabilityDocsToFetch)) {
      const docSnap = await getDoc(doc(db, 'availability', docId));
      fetchedMonthlyData[docId] = docSnap.exists() ? (docSnap.data() as AvailabilityData) : null;
      if (!docSnap.exists()) {
        console.log(`[isDateRangeAvailable] No availability document found for ${docId} (Accommodation: ${accommodationId}).`);
      } else {
        console.log(`[isDateRangeAvailable] Fetched availability for ${docId}:`, docSnap.data()?.days);
      }
    }

    for (const docId in availabilityDocsToFetch) {
        const { daysInThisMonth } = availabilityDocsToFetch[docId];
        const monthData = fetchedMonthlyData[docId];

        if (!monthData) { 
            console.log(`[isDateRangeAvailable] Doc ${docId} not found. All days in this month for range are considered available for ${accommodationId}.`);
            continue;
        }

        for (const dayStr of daysInThisMonth) {
            if (monthData.days && monthData.days[dayStr]) {
                console.log(`[isDateRangeAvailable] Day ${dayStr} in ${docId} for ${accommodationId} is explicitly marked as unavailable (status: ${monthData.days[dayStr]}). Range is UNAVAILABLE.`);
                return false;
            }
            // console.log(`[isDateRangeAvailable] Day ${dayStr} in ${docId} for ${accommodationId} is available (not in days map or days map empty).`);
        }
    }
    console.log(`[isDateRangeAvailable] All checked days are available for ${accommodationId} in the range. Range is AVAILABLE.`);
    return true; 
  } catch (error) {
    console.error(`[isDateRangeAvailable] Error checking availability for ${accommodationId}:`, error);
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
    
    if (parsedOutput?.bedrooms) {
        constraints.push(where('bedrooms', '>=', parsedOutput.bedrooms));
    }


    constraints.push(orderBy('name')); // Default ordering
    if (!parsedOutput?.startDate && !parsedOutput?.minDurationDays) { // Apply limit only for broad searches
        constraints.push(limit(10));
    }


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
        bedrooms: data.bedrooms ?? 0,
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
      console.log(`[findAccommodationsFlow] Attempting date filtering with startDate: ${parsedOutput.startDate}, endDate: ${parsedOutput.endDate}`);
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        const reqEnd = parseISO(parsedOutput.endDate);
        if (!isValid(reqStart) || !isValid(reqEnd) || isNaN(reqStart.getTime()) || isNaN(reqEnd.getTime())) {
            console.error("[findAccommodationsFlow] Invalid start or end date parsed from AI output. Aborting date filter.", {start: parsedOutput.startDate, end: parsedOutput.endDate});
            results = []; // If dates are crucial and invalid, return no results.
        } else {
            console.log(`[findAccommodationsFlow] Parsed dates for filtering: reqStart=${format(reqStart, 'yyyy-MM-dd')}, reqEnd=${format(reqEnd, 'yyyy-MM-dd')}`);
            const dateFilteredAccommodations: Accommodation[] = [];
            for (const acc of results) {
              if (await isDateRangeAvailable(acc.id, reqStart, reqEnd)) {
                dateFilteredAccommodations.push(acc);
              } else {
                console.log(`[findAccommodationsFlow] Accommodation ${acc.id} (${acc.name}) is NOT available for the date range.`);
              }
            }
            results = dateFilteredAccommodations;
            console.log(`[findAccommodationsFlow] After date filtering: ${results.length} accommodations.`);
        }
      } catch (e) {
        console.error("[findAccommodationsFlow] Error processing start/end date for availability:", e);
        results = []; // Error during date processing, return no results.
      }
    } else if (parsedOutput?.startDate && parsedOutput?.minDurationDays) {
      console.log(`[findAccommodationsFlow] Attempting duration filtering with startDate: ${parsedOutput.startDate}, minDuration: ${parsedOutput.minDurationDays}`);
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        if (!isValid(reqStart) || isNaN(reqStart.getTime())) {
            console.error("[findAccommodationsFlow] Invalid start date parsed for duration search. Aborting date filter.", {start: parsedOutput.startDate});
            results = [];
        } else {
            console.log(`[findAccommodationsFlow] Parsed start date for duration filtering: reqStart=${format(reqStart, 'yyyy-MM-dd')}`);
            const minDuration = parsedOutput.minDurationDays;
            const maxDuration = parsedOutput.maxDurationDays || minDuration; 

            const dateFilteredAccommodations: Accommodation[] = [];
            for (const acc of results) {
              let foundSlot = false;
              for (let d = minDuration; d <= maxDuration; d++) {
                const potentialEndDate = addDays(reqStart, d - 1); // d-1 because duration includes start day
                if (await isDateRangeAvailable(acc.id, reqStart, potentialEndDate)) {
                  console.log(`[findAccommodationsFlow] Accommodation ${acc.id} (${acc.name}) IS available for duration ${d} days starting ${format(reqStart, 'yyyy-MM-dd')}.`);
                  foundSlot = true;
                  break;
                }
              }
              if (foundSlot) {
                dateFilteredAccommodations.push(acc);
              } else {
                 console.log(`[findAccommodationsFlow] Accommodation ${acc.id} (${acc.name}) is NOT available for any duration between ${minDuration}-${maxDuration} days starting ${format(reqStart, 'yyyy-MM-dd')}.`);
              }
            }
            results = dateFilteredAccommodations;
            console.log(`[findAccommodationsFlow] After duration-based date filtering: ${results.length} accommodations.`);
        }
      } catch (e) {
        console.error("[findAccommodationsFlow] Error processing start date and duration for availability:", e);
        results = [];
      }
    }

    // Amenity-based filtering
    if (parsedOutput?.amenities && parsedOutput.amenities.length > 0) {
      const requestedAmenitiesLower = parsedOutput.amenities.map(a => a.toLowerCase());
      results = results.filter(acc => {
        const accommodationAmenitiesLower = acc.amenities.map(am => am.name.toLowerCase());
        const allRequestedFound = requestedAmenitiesLower.every(reqAm => accommodationAmenitiesLower.includes(reqAm));
        if (!allRequestedFound) {
            console.log(`[findAccommodationsFlow] Accommodation ${acc.id} (${acc.name}) filtered out. Missing one or more amenities: ${requestedAmenitiesLower.join(', ')}. Has: ${accommodationAmenitiesLower.join(', ')}`);
        }
        return allRequestedFound;
      });
      console.log(`[findAccommodationsFlow] After amenity filtering for [${requestedAmenitiesLower.join(', ')}]: ${results.length} accommodations.`);
    }


    console.log(`[findAccommodationsFlow] Returning ${results.length} accommodations after all filtering.`);
    return { accommodations: results, parsedRequest: parsedOutput };
  }
);

