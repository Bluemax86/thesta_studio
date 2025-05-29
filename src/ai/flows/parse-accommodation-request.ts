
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
  model: 'googleai/gemini-1.5-flash-latest',
  input: {schema: ParseAccommodationRequestInputSchema},
  output: {schema: ParseAccommodationRequestOutputSchema},
  prompt: `You are an expert reservation agent. You can read a natural language prompt and decipher the different components to enable a reservation search for available accommodation.
   From the prompt you should extract the start date and the end date for the date range requested,
    maximum number of days, minimum number of days, 
    how many adults, the type of accommodation, any amenities listed and how many bedrooms requested.
     Not all the information may be provided, so extract only the information entered in the prompt.
      Here is the prompt:
  Request: {{{request}}}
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
          // Validate the AI output. Zod will strip out any extra fields not in the schema if `passthrough()` isn't used.
          // Since all fields in schema are optional, an empty object {} is valid if AI omits everything.
          ParseAccommodationRequestOutputSchema.parse(output); 
          console.log(`[parseAccommodationRequestFlow] AI output successfully validated against Zod schema.`);
        } catch (zodError: any) {
          console.error(`[parseAccommodationRequestFlow] Zod validation failed for AI output on attempt ${attempt + 1}:`, zodError.issues || zodError);
          lastError = zodError; 
          if (attempt < MAX_RETRIES) {
            const delay = RETRY_DELAY_MS * (attempt + 1);
            console.warn(`[parseAccommodationRequestFlow] Zod validation failed. Retrying in ${delay / 1000}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            continue; 
          } else {
             console.error(`[parseAccommodationRequestFlow] Zod validation failed. Max retries reached.`);
             break; 
          }
        }
        
        return output!;
      } catch (error: any) {
        lastError = error;
        console.error(`[parseAccommodationRequestFlow] Error during AI call (Attempt ${attempt + 1}/${MAX_RETRIES + 1}):`, error);
        
        const errorMessage = String(error.message || error);
        // Check for common retryable errors like model overload or temporary unavailability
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
        } else {
          console.error(`[parseAccommodationRequestFlow] Non-retryable error or max retries reached for other errors. Error: ${errorMessage}`);
          // Ensure lastError is an actual Error object for consistent handling upstream
          if (!(lastError instanceof Error)) {
            lastError = new Error(String(lastError.message || lastError.detail || String(lastError)));
          }
          throw lastError;
        }
      }
    }
    // If loop finishes due to max retries (e.g. for 503 errors), throw the last error encountered.
    // This ensures the calling flow knows about the persistent failure.
    console.error(`[parseAccommodationRequestFlow] Throwing last error after all retries:`, lastError);
     // Ensure lastError is an actual Error object
    if (lastError && !(lastError instanceof Error)) {
        lastError = new Error(String(lastError.message || lastError.detail || String(lastError)));
    } else if (!lastError) {
        lastError = new Error("Unknown error in parseAccommodationRequestFlow after retries.");
    }
    throw lastError; 
  }
);

