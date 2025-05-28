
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
  console.log(`[parseAccommodationRequest WRAPPER] Calling flow with input: ${JSON.stringify(input)}`);
  return parseAccommodationRequestFlow(input);
}

const prompt = ai.definePrompt({
  name: 'parseAccommodationRequestPrompt',
  model: 'googleai/gemini-1.5-flash-latest', // Added model specification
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
    console.log(`[parseAccommodationRequestFlow] Flow invoked with input: ${JSON.stringify(input)}`);
    const MAX_RETRIES = 2; // Total 3 attempts (1 initial + 2 retries)
    const RETRY_DELAY_MS = 1500;
    let lastError: any = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[parseAccommodationRequestFlow] Attempt ${attempt + 1} to call AI model.`);
        const {output} = await prompt(input);
        console.log(`[parseAccommodationRequestFlow] AI model call successful on attempt ${attempt + 1}. Raw output: ${JSON.stringify(output)}`);
        
        try {
          ParseAccommodationRequestOutputSchema.parse(output); 
          console.log(`[parseAccommodationRequestFlow] AI output successfully validated against Zod schema.`);
        } catch (zodError: any) {
          console.error(`[parseAccommodationRequestFlow] Zod validation failed for AI output on attempt ${attempt + 1}:`, zodError.issues || zodError);
          lastError = zodError; // Store Zod error as lastError
          // If Zod validation fails, it's a critical error for this attempt, treat similar to other errors
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * (attempt + 1);
            console.warn(`[parseAccommodationRequestFlow] Zod validation failed. Retrying in ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            continue; // Go to next attempt
          } else {
             console.error(`[parseAccommodationRequestFlow] Zod validation failed. Max retries reached.`);
             break; // Break loop if max retries reached for Zod error
          }
        }
        
        return output!;
      } catch (error: any) {
        lastError = error;
        console.error(`[parseAccommodationRequestFlow] Error during AI call (Attempt ${attempt + 1}/${MAX_RETRIES + 1}):`, error); // Log the full error object
        
        const errorMessage = String(error.message || error);
        if (errorMessage.includes("503") || errorMessage.includes("overloaded") || errorMessage.includes("model is overloaded")) {
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * (attempt + 1);
            console.warn(`[parseAccommodationRequestFlow] AI model overloaded or unavailable. Retrying in ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            console.error(`[parseAccommodationRequestFlow] AI model overloaded or unavailable. Max retries reached.`);
            break; 
          }
        } else {
          // Non-retryable error (like auth, invalid arg, etc.) or Zod error after retries
          console.error(`[parseAccommodationRequestFlow] Non-retryable error or max retries reached for other errors.`);
          throw lastError; // Rethrow the last encountered error
        }
      }
    }
    // If loop finishes due to max retries without returning, throw the last error.
    console.error(`[parseAccommodationRequestFlow] Throwing last error after all retries:`, lastError);
    throw lastError; 
  }
);
