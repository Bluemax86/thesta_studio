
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


// Main exported function (Server Action)
export async function findAccommodations(input: FindAccommodationsInput): Promise<FindAccommodationsOutput> {
  console.log(`[EXPORTED findAccommodations ACTION] Being called with: ${JSON.stringify(input)}`); // NEW LOG
  return findAccommodationsGenkitFlow(input);
}

/**
 * Checks if a given date range is available for a specific accommodation.
 * A date is considered available if it's NOT explicitly marked as unavailable in Firestore's 'availability' collection.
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
  console.log(`[isDateRangeAvailable] Checking availability for ACC_ID: ${accommodationId} from ${format(startDate, 'yyyy-MM-dd')} to ${format(endDate, 'yyyy-MM-dd')}`);

  try {
    const datesToCheck = eachDayOfInterval({ start: startDate, end: endDate });
    if (datesToCheck.length === 0) {
        console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Empty date range provided, returning true (vacuously available).`);
        return true;
    }
    console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Dates in range to check:`, datesToCheck.map(d => format(d, 'yyyy-MM-dd')));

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
    console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Need to check availability documents:`, Object.keys(availabilityDocsToFetch));

    const fetchedMonthlyData: Record<string, AvailabilityData | null> = {};
    for (const docId of Object.keys(availabilityDocsToFetch)) {
      const docRef = doc(db, 'availability', docId);
      console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Fetching availability doc: ${docRef.path}`);
      const docSnap = await getDoc(docRef);
      fetchedMonthlyData[docId] = docSnap.exists() ? (docSnap.data() as AvailabilityData) : null;
      if (!docSnap.exists()) {
        console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - No availability document found for ${docId}. All days in this month for the range are considered AVAILABLE.`);
      } else {
        console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Fetched availability for ${docId}. Days marked unavailable:`, docSnap.data()?.days ? Object.keys(docSnap.data()?.days ?? {}).join(', ') : "None");
      }
    }

    for (const docId in availabilityDocsToFetch) {
        const { daysInThisMonth } = availabilityDocsToFetch[docId];
        const monthData = fetchedMonthlyData[docId];

        // If doc doesn't exist OR days map is missing/empty, all checked days in this month are available.
        if (!monthData || !monthData.days) {
            console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Doc ${docId} has no 'days' map or was not found. All checked days (${Array.from(daysInThisMonth).join(', ')}) in this month are considered AVAILABLE for this range segment.`);
            continue;
        }

        for (const dayStr of daysInThisMonth) { // dayStr is like "19", "20" from the input range
            if (monthData.days[dayStr]) { // If an entry for this day exists in the Firestore 'days' map
                console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - DAY ${dayStr} of month in ${docId} IS EXPLICITLY UNAVAILABLE (status: ${monthData.days[dayStr]}). Entire range check fails.`);
                return false; // If ANY day in the range is explicitly marked unavailable, the whole range is unavailable.
            }
            // If dayStr is NOT a key in monthData.days, it means it's available for this specific day.
            console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Day ${dayStr} of month in ${docId} is available (not found in .days map).`);
        }
    }
    console.log(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - All checked days are available. Entire range check passes.`);
    return true;
  } catch (error) {
    console.error(`[isDateRangeAvailable] ACC_ID: ${accommodationId} - Error during availability check:`, error);
    return false; // Default to unavailable on error
  }
}


const findAccommodationsGenkitFlow = ai.defineFlow(
  {
    name: 'findAccommodationsFlow',
    inputSchema: FindAccommodationsInputSchema,
    outputSchema: FindAccommodationsOutputSchema,
  },
  async (input) => {
    console.log(`[findAccommodationsFlow] Flow received input: ${JSON.stringify(input)}`);
    let parsedOutput: ParseAccommodationRequestOutput | null = null;
    const isNonEmptyQuery = input.query && input.query.trim() !== "";

    if (isNonEmptyQuery) {
      console.log(`[findAccommodationsFlow] Non-empty query received: "${input.query}". Calling parseAccommodationRequest.`);
      try {
        parsedOutput = await parseAccommodationRequest({ request: input.query });
        console.log(`[findAccommodationsFlow] Parsed AI output from parseAccommodationRequest: ${JSON.stringify(parsedOutput)}`);
        if (!parsedOutput || Object.keys(parsedOutput).length === 0) {
            console.warn(`[findAccommodationsFlow] AI parsing resulted in empty or null output for non-empty query: "${input.query}". Treating as parsing failure for specific filters.`);
            parsedOutput = null; // Treat as parsing failure for subsequent specific filters
        }
      } catch (aiError: any) {
        console.error(`[findAccommodationsFlow] Error during parseAccommodationRequest: ${aiError?.message || String(aiError)}. Proceeding without parsed parameters.`);
        parsedOutput = null; // Ensure parsedOutput is null on error
      }
    } else {
      console.log("[findAccommodationsFlow] Empty query received. Skipping AI parsing, will fetch default accommodations.");
      // parsedOutput remains null, which is correct for empty query.
    }

    // If it was a non-empty query but AI parsing failed (parsedOutput is null), return empty results.
    // This prevents showing default listings if the user intended a specific, but unparseable, query.
    if (isNonEmptyQuery && parsedOutput === null) {
      console.warn(`[findAccommodationsFlow] AI parsing failed for a non-empty query ("${input.query}"). Returning empty accommodations list.`);
      return { accommodations: [], parsedRequest: null };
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

    constraints.push(orderBy('name'));
    // Apply limit only if no specific date or duration filters are present from AI parsing,
    // or if it's an empty query (initial load).
    // If parsedOutput is null (empty query OR failed parse of non-empty query that didn't ask for dates), limit is applied.
    // If parsedOutput exists AND has startDate OR minDurationDays, limit is NOT applied here yet.
    if (!parsedOutput || (!parsedOutput.startDate && !parsedOutput.minDurationDays)) {
        constraints.push(limit(10));
    }


    const accommodationsRef = collection(db, 'accommodations');
    const firestoreQuery = query(accommodationsRef, ...constraints);

    console.log('[findAccommodationsFlow] Executing Firestore query with constraints:', constraints.map(c => JSON.stringify(c)));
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
      console.log(`[findAccommodationsFlow] Attempting date filtering with AI-parsed startDate: ${parsedOutput.startDate}, endDate: ${parsedOutput.endDate}`);
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        const reqEnd = parseISO(parsedOutput.endDate);

        if (!isValid(reqStart) || !isValid(reqEnd) || reqStart.getTime() > reqEnd.getTime() ) {
            console.error("[findAccommodationsFlow] Invalid start or end date parsed from AI output. Aborting date filter, returning no results for this query.", {start: parsedOutput.startDate, end: parsedOutput.endDate});
            results = [];
        } else {
            console.log(`[findAccommodationsFlow] Parsed dates for filtering: reqStart=${format(reqStart, 'yyyy-MM-dd')}, reqEnd=${format(reqEnd, 'yyyy-MM-dd')}`);
            const dateFilteredAccommodations: Accommodation[] = [];
            for (const acc of results) {
              if (await isDateRangeAvailable(acc.id, reqStart, reqEnd)) {
                dateFilteredAccommodations.push(acc);
              } else {
                console.log(`[findAccommodationsFlow] ACC_ID: ${acc.id} (${acc.name}) is NOT available for the date range based on isDateRangeAvailable.`);
              }
            }
            results = dateFilteredAccommodations;
            console.log(`[findAccommodationsFlow] After strict date range filtering: ${results.length} accommodations.`);
        }
      } catch (e) {
        console.error("[findAccommodationsFlow] Error processing start/end date for availability. Returning no results for this query.", e);
        results = [];
      }
    } else if (parsedOutput?.startDate && parsedOutput?.minDurationDays) {
      console.log(`[findAccommodationsFlow] Attempting duration filtering with startDate: ${parsedOutput.startDate}, minDuration: ${parsedOutput.minDurationDays}`);
      try {
        const reqStart = parseISO(parsedOutput.startDate);
        if (!isValid(reqStart) || isNaN(reqStart.getTime())) {
            console.error("[findAccommodationsFlow] Invalid start date parsed for duration search. Aborting date filter, returning no results for this query.", {start: parsedOutput.startDate});
            results = [];
        } else {
            console.log(`[findAccommodationsFlow] Parsed start date for duration filtering: reqStart=${format(reqStart, 'yyyy-MM-dd')}`);
            const minDuration = parsedOutput.minDurationDays;
            const maxDuration = parsedOutput.maxDurationDays || minDuration;

            const dateFilteredAccommodations: Accommodation[] = [];
            for (const acc of results) {
              let foundSlot = false;
              for (let d = minDuration; d <= maxDuration; d++) {
                const potentialEndDate = addDays(reqStart, d - 1);
                if (await isDateRangeAvailable(acc.id, reqStart, potentialEndDate)) {
                  console.log(`[findAccommodationsFlow] ACC_ID: ${acc.id} (${acc.name}) IS available for duration ${d} days starting ${format(reqStart, 'yyyy-MM-dd')}.`);
                  foundSlot = true;
                  break;
                }
              }
              if (foundSlot) {
                dateFilteredAccommodations.push(acc);
              } else {
                 console.log(`[findAccommodationsFlow] ACC_ID: ${acc.id} (${acc.name}) is NOT available for any duration between ${minDuration}-${maxDuration} days starting ${format(reqStart, 'yyyy-MM-dd')}.`);
              }
            }
            results = dateFilteredAccommodations;
            console.log(`[findAccommodationsFlow] After duration-based date filtering: ${results.length} accommodations.`);
        }
      } catch (e) {
        console.error("[findAccommodationsFlow] Error processing start date and duration for availability. Returning no results for this query.", e);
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
            console.log(`[findAccommodationsFlow] ACC_ID: ${acc.id} (${acc.name}) filtered out. Missing one or more amenities: ${requestedAmenitiesLower.join(', ')}. Has: ${accommodationAmenitiesLower.join(', ')}`);
        }
        return allRequestedFound;
      });
      console.log(`[findAccommodationsFlow] After amenity filtering for [${requestedAmenitiesLower.join(', ')}]: ${results.length} accommodations.`);
    }

    console.log(`[findAccommodationsFlow] FINAL - Returning ${results.length} accommodations after all filtering. Parsed request for UI: ${JSON.stringify(parsedOutput)}`);
    return { accommodations: results, parsedRequest: parsedOutput };
  }
);

