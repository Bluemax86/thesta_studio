
'use server';

/**
 * @fileOverview Parses accommodation requests from natural language input.
 *
 * - parseAccommodationRequest - A function that parses the accommodation request.
 * - ParseAccommodationRequestInput - The input type for the parseAccommodationRequest function.
 * - ParseAccommodationRequestOutput - The return type for the parseAccommodationRequest function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ParseAccommodationRequestInputSchema = z.object({
  request: z.string().describe('The accommodation request in natural language.'),
});
export type ParseAccommodationRequestInput = z.infer<typeof ParseAccommodationRequestInputSchema>;

const ParseAccommodationRequestOutputSchema = z.object({
  adults: z.number().int().min(1).optional().describe('The number of adults.'),
  children: z.number().int().min(0).optional().describe('The number of children.'),
  bedrooms: z.number().int().min(1).optional().describe('The desired number of bedrooms.'),
  startDate: z
    .string()
    .optional()
    .describe('The desired check-in date in ISO 8601 format (YYYY-MM-DD).'),
  endDate: z
    .string()
    .optional()
    .describe('The desired check-out date in ISO 8601 format (YYYY-MM-DD).'),
  minDurationDays: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('The minimum duration of stay in days.'),
  maxDurationDays: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('The maximum duration of stay in days.'),
  amenities: z
    .array(z.string())
    .optional()
    .describe('A list of amenities requested by the user (e.g., Pool, WiFi, Kitchen). Capitalize the first letter of each amenity.'),
});
export type ParseAccommodationRequestOutput = z.infer<typeof ParseAccommodationRequestOutputSchema>;

export async function parseAccommodationRequest(
  input: ParseAccommodationRequestInput
): Promise<ParseAccommodationRequestOutput> {
  return parseAccommodationRequestFlow(input);
}

const prompt = ai.definePrompt({
  name: 'parseAccommodationRequestPrompt',
  input: {schema: ParseAccommodationRequestInputSchema},
  output: {schema: ParseAccommodationRequestOutputSchema},
  prompt: `You are an AI assistant designed to parse accommodation requests from natural language.

  Extract the number of adults, number of children, desired number of bedrooms, desired check-in date, desired check-out date,
  minimum duration of stay in days, maximum duration of stay in days, and any mentioned amenities from the following request.
  For amenities, list common terms like "Pool", "WiFi", "Kitchen", "Parking", "Air Conditioning", "Beach Access", "Gym", "Hot Tub". Capitalize the first letter of each amenity.

  Request: {{{request}}}

  If any information is not explicitly provided, leave the corresponding output field empty. Dates MUST be in ISO 8601 format (YYYY-MM-DD). Do not invent dates if they are not provided.
  Return amenities as an array of strings. For example, if the user asks for "a place with a pool and wifi", the amenities array should be ["Pool", "WiFi"].
  If the user mentions "1 bedroom", "2 bedrooms", "a three-bedroom place", etc., extract the number of bedrooms.
`,
});

const parseAccommodationRequestFlow = ai.defineFlow(
  {
    name: 'parseAccommodationRequestFlow',
    inputSchema: ParseAccommodationRequestInputSchema,
    outputSchema: ParseAccommodationRequestOutputSchema,
  },
  async (input) => {
    const MAX_RETRIES = 2; // Total 3 attempts (1 initial + 2 retries)
    const RETRY_DELAY_MS = 1500;
    let lastError: any = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[parseAccommodationRequestFlow] Attempt ${attempt + 1} to call AI model with input: ${JSON.stringify(input)}`);
        const {output} = await prompt(input);
        console.log(`[parseAccommodationRequestFlow] AI model call successful on attempt ${attempt + 1}. Parsed amenities: ${JSON.stringify(output?.amenities)}, Parsed bedrooms: ${output?.bedrooms}`);
        return output!;
      } catch (error: any) {
        lastError = error;
        console.error(`[parseAccommodationRequestFlow] Error during AI call (Attempt ${attempt + 1}/${MAX_RETRIES + 1}):`, error);
        if (error.message && (error.message.includes("503") || error.message.includes("overloaded"))) {
          if (attempt < MAX_RETRIES) {
            console.warn(`[parseAccommodationRequestFlow] AI model overloaded. Retrying in ${RETRY_DELAY_MS * (attempt + 1) / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS * (attempt + 1) ));
          } else {
            console.error(`[parseAccommodationRequestFlow] AI model overloaded. Max retries reached.`);
            break;
          }
        } else {
          console.error(`[parseAccommodationRequestFlow] Non-retryable error during AI call.`);
          throw error; // Rethrow non-retryable errors immediately
        }
      }
    }
    console.error(`[parseAccommodationRequestFlow] Throwing last error after retries:`, lastError);
    throw lastError; // Throw the last error if all retries fail
  }
);

