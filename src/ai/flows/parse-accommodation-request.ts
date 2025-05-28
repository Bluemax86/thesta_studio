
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
        
        // Validate output against schema (Genkit prompt does this, but an explicit check can be useful for debugging)
        try {
          ParseAccommodationRequestOutputSchema.parse(output); 
          console.log(`[parseAccommodationRequestFlow] AI output successfully validated against Zod schema.`);
        } catch (zodError) {
          console.error(`[parseAccommodationRequestFlow] Zod validation failed for AI output on attempt ${attempt + 1}:`, zodError);
          // Decide if this should be a retryable error or a hard fail
          // For now, let's treat it as a hard fail for this attempt, but it won't retry unless it's also a 503
          throw zodError; 
        }
        
        return output!;
      } catch (error: any) {
        lastError = error;
        console.error(`[parseAccommodationRequestFlow] Error during AI call or validation (Attempt ${attempt + 1}/${MAX_RETRIES + 1}):`, error); // Log the full error object
        
        // Check for Zod validation error specifically if needed, otherwise check for common retryable errors
        if (error.message && (error.message.includes("503") || error.message.includes("overloaded") || (error.name === 'ZodError' && attempt < MAX_RETRIES ))) {
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * (attempt + 1);
            console.warn(`[parseAccommodationRequestFlow] AI model issue or validation error. Retrying in ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            console.error(`[parseAccommodationRequestFlow] AI model issue or validation error. Max retries reached.`);
            break; 
          }
        } else if (error.name === 'ZodError') {
          console.error(`[parseAccommodationRequestFlow] AI output did not match schema and not retrying.`, error.issues);
          throw error; // Rethrow Zod errors if not retrying
        }
         else {
          console.error(`[parseAccommodationRequestFlow] Non-retryable error during AI call.`);
          throw error; // Rethrow non-retryable errors immediately
        }
      }
    }
    console.error(`[parseAccommodationRequestFlow] Throwing last error after retries:`, lastError);
    throw lastError; // Throw the last error if all retries fail
  }
);
