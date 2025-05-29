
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
import { ZodError } from 'zod'; // Import ZodError for more specific error handling

const ParseAccommodationRequestInputSchema = z.object({
  request: z.string().describe('The accommodation request in natural language.'),
});
export type ParseAccommodationRequestInput = z.infer<typeof ParseAccommodationRequestInputSchema>;

// Updated schema to match Gemini output (as per user request)
const ParseAccommodationRequestOutputSchema = z.object({
  startDate: z
    .string()
    .optional()
    .describe('The desired check-in date in ISO 8601 format (YYYY-MM-DD). Example: "2025-06-01".'),
  endDate: z
    .string()
    .optional()
    .describe('The desired check-out date in ISO 8601 format (YYYY-MM-DD). Example: "2025-06-30".'),
  minDurationDays: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('The minimum duration of stay in days. Example: 4 for "4 nights".'),
  maxDurationDays: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('The maximum duration of stay in days. Example: 4 for "4 nights".'),
  adults: z.number().int().min(1).optional().describe('The number of adults. Example: 2.'),
  children: z.number().int().min(0).optional().describe('The number of children.'), // Kept from previous schema
  amenities: z
    .array(z.string())
    .optional()
    .describe('A list of amenities requested by the user (e.g., Pool, Spa). Capitalize the first letter of each amenity.'),
  bedrooms: z.number().int().min(1).optional().describe('The desired number of bedrooms.'),
  accommodationType: z // Added as per user request to match Gemini output
    .string()
    .optional()
    .describe('The type of accommodation requested (e.g., Villa, Cabin).'),
});
export type ParseAccommodationRequestOutput = z.infer<typeof ParseAccommodationRequestOutputSchema>;

export async function parseAccommodationRequest(
  input: ParseAccommodationRequestInput
): Promise<ParseAccommodationRequestOutput> {
  console.log(`[parseAccommodationRequest WRAPPER] Calling flow with input: ${JSON.stringify(input)}`);
  return parseAccommodationRequestFlow(input);
}

// IMPORTANT: User has customized this prompt and instructed NOT TO CHANGE IT.
// Reverting to the prompt version before my last modification.
const prompt = ai.definePrompt({
  name: 'parseAccommodationRequestPrompt',
  model: 'googleai/gemini-1.5-flash-latest',
  input: {schema: ParseAccommodationRequestInputSchema},
  output: {schema: ParseAccommodationRequestOutputSchema},
  prompt: `You are an expert reservation agent. Your primary task is to parse a user's natural language request for an accommodation and extract specific parameters. It is crucial that you only return fields for which the user has explicitly provided information in their request. If a parameter is not mentioned, it should be completely omitted from your output. Do not invent or assume values for missing parameters.

  Current date for context: ${new Date().toLocaleDateString('en-CA')} (YYYY-MM-DD).

  Based on the user's request, extract the following parameters if they are present:
  1.  Start Date: The desired check-in date. If a month is mentioned without a specific day, assume the 1st of that month. If a year is not specified, assume the current year unless the specified month/day has already passed in the current year, in which case assume the next year. Format as YYYY-MM-DD.
  2.  End Date: The desired check-out date. If a duration (e.g., "for 7 days", "for a week") is mentioned along with a start date, calculate the end date. Format as YYYY-MM-DD.
  3.  Minimum Number of Days: If the user specifies a duration (e.g., "for 5 nights", "a week long"), extract this as an integer representing the number of nights.
  4.  Maximum Number of Days: If the user specifies a flexible duration or a range (e.g., "for 3 to 5 days"), use the upper limit. Otherwise, this can be the same as the minimum if a single duration is given.
  5.  Number of Adults: The number of adults for the booking.
  6.  Number of Children: The number of children. (Omit if not specified)
  7.  Amenities: A list of amenities requested by the user (e.g., Pool, WiFi, Kitchen). Capitalize the first letter of each amenity.
  8.  Bedrooms Requested: The desired number of bedrooms. (Omit if not specified)
  9.  Type of Accommodation: The type of accommodation, if specified (e.g., Villa, Cabin, Condo). (Omit if not specified)

  Example User Request: "Show me all accommodations for 2 people for the month of June for 4 nights, that has a pool"
  Expected AI Output based on the example (assuming current year before June):
  {
    "startDate": "CURRENT_YEAR-06-01",
    "endDate": "CURRENT_YEAR-06-05", // Calculated: June 1 + 4 nights = check-out June 5
    "minDurationDays": 4,
    "maxDurationDays": 4,
    "adults": 2,
    "amenities": ["Pool"]
  }
  (Note: "bedrooms", "children", "accommodationType" would be omitted as they are not in the example request)

  User Request: {{{request}}}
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
    const MAX_RETRIES = 2;
    const RETRY_DELAY_MS = 1500;
    let lastError: any = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[parseAccommodationRequestFlow] Attempt ${attempt + 1} to call AI model.`);
        const {output} = await prompt(input);
        console.log(`[parseAccommodationRequestFlow] AI model call successful on attempt ${attempt + 1}. Raw output: ${JSON.stringify(output)}`);
        
        // Validate output against schema. Genkit does this, but explicit validation helps with typed errors.
        const validatedOutput = ParseAccommodationRequestOutputSchema.parse(output);
        console.log(`[parseAccommodationRequestFlow] AI output successfully validated against Zod schema.`);
        return validatedOutput;

      } catch (error: any) {
        lastError = error;
        console.error(`[parseAccommodationRequestFlow] Error during AI call or validation (Attempt ${attempt + 1}/${MAX_RETRIES + 1}):`, error instanceof ZodError ? error.issues : error);
        
        const errorMessage = String(error.message || error);
        if (errorMessage.includes("503") || errorMessage.includes("overloaded") || errorMessage.includes("model is overloaded") || errorMessage.includes("Service Unavailable")) {
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * (attempt + 1);
            console.warn(`[parseAccommodationRequestFlow] AI model overloaded or unavailable. Retrying in ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            console.error(`[parseAccommodationRequestFlow] AI model overloaded or unavailable. Max retries reached.`);
            lastError = new Error(`AI model is temporarily overloaded. Please try again later. Original error: ${errorMessage}`);
            break; 
          }
        } else if (error instanceof ZodError) {
          console.error('[parseAccommodationRequestFlow] Zod validation failed for AI output:', error.issues);
          lastError = new Error(`AI output validation failed: ${error.issues.map(i => `${i.path.join('.')} - ${i.message}`).join(', ')}`);
          // Do not retry on Zod errors as it means the AI's output structure is wrong.
          break;
        } else {
          // For other errors (like API key issues, or unexpected Genkit errors), log them but don't automatically retry unless specifically a 503.
          console.error(`[parseAccommodationRequestFlow] Non-retryable error or max retries reached for other errors. Error: ${errorMessage}`);
          if (!(lastError instanceof Error)) {
            // Ensure lastError is an Error object for consistent throwing
             lastError = new Error(String(lastError.message || lastError.detail || String(lastError)));
          }
           // Do not break, let it retry for other non-503 errors up to MAX_RETRIES
           if (attempt >= MAX_RETRIES) break; // Break if max retries reached
           const delay = RETRY_DELAY_MS * (attempt + 1); // Apply delay for other retries as well
           console.warn(`[parseAccommodationRequestFlow] Retrying non-503 error in ${delay / 1000}s...`);
           await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    console.error(`[parseAccommodationRequestFlow] Throwing last error after all retries:`, lastError);
    if (lastError && !(lastError instanceof Error)) {
        lastError = new Error(String(lastError.message || lastError.detail || String(lastError)));
    } else if (!lastError) {
        lastError = new Error("Unknown error in parseAccommodationRequestFlow after retries.");
    }
    throw lastError; 
  }
);

