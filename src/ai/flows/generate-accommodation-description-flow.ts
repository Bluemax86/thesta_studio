
'use server';
/**
 * @fileOverview Generates an accommodation description using AI.
 *
 * - generateAccommodationDescription - A function that generates the accommodation description.
 * - GenerateAccommodationDescriptionInput - The input type for the function.
 * - GenerateAccommodationDescriptionOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { AccommodationType } from '@/lib/types';
import { ACCOMMODATION_TYPES } from '@/lib/types';


const GenerateAccommodationDescriptionInputSchema = z.object({
  name: z.string().describe('The name of the accommodation.'),
  type: z.enum(ACCOMMODATION_TYPES).describe('The type of accommodation (e.g., Villa, Cabin).'),
  location: z.string().describe('The location of the accommodation.'),
  bedrooms: z.number().int().min(0).describe('The number of bedrooms in the accommodation.'),
  maxGuests: z.number().int().min(1).describe('The maximum number of guests the accommodation can host.'),
  amenities: z.array(z.string()).describe('A list of amenities available at the accommodation.'),
  userPrompt: z.string().optional().describe('Optional user-provided keywords or specific points to include in the description.'),
});
export type GenerateAccommodationDescriptionInput = z.infer<typeof GenerateAccommodationDescriptionInputSchema>;

const GenerateAccommodationDescriptionOutputSchema = z.object({
  description: z.string().describe('The AI-generated accommodation description.'),
});
export type GenerateAccommodationDescriptionOutput = z.infer<typeof GenerateAccommodationDescriptionOutputSchema>;

export async function generateAccommodationDescription(
  input: GenerateAccommodationDescriptionInput
): Promise<GenerateAccommodationDescriptionOutput> {
  return generateAccommodationDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateAccommodationDescriptionPrompt',
  input: {schema: GenerateAccommodationDescriptionInputSchema},
  output: {schema: GenerateAccommodationDescriptionOutputSchema},
  prompt: `You are an expert copywriter specializing in crafting compelling descriptions for vacation rentals.
Generate an engaging and informative description for the following accommodation.
Highlight its key features and create an inviting tone for potential guests. Make it sound luxurious and appealing.

Accommodation Details:
Name: {{name}}
Type: {{type}}
Location: {{location}}
Bedrooms: {{bedrooms}}
Maximum Guests: {{maxGuests}}
Amenities:
{{#if amenities.length}}
  {{#each amenities}}
  - {{this}}
  {{/each}}
{{else}}
- None specified.
{{/if}}

{{#if userPrompt}}
User's specific focus/keywords: "{{userPrompt}}"
Please ensure the description incorporates these elements or this theme.
{{/if}}

Generate a description that is approximately 2-4 paragraphs long. Ensure it is well-written, grammatically correct, and enticing.
Focus on the experience and benefits for the guest.
Do not include a direct call to action like "Book now!".
Do not list the amenities again in a bulleted list format in your generated description if they were provided above; instead, weave them naturally into the prose.
`,
});

const generateAccommodationDescriptionFlow = ai.defineFlow(
  {
    name: 'generateAccommodationDescriptionFlow',
    inputSchema: GenerateAccommodationDescriptionInputSchema,
    outputSchema: GenerateAccommodationDescriptionOutputSchema,
  },
  async (rawInput) => {
    // Ensure amenities is an array, even if it's empty, for the prompt
    const input = {
        ...rawInput,
        amenities: rawInput.amenities || [],
    };

    const MAX_RETRIES = 2; // Total 3 attempts (1 initial + 2 retries)
    const RETRY_DELAY_MS = 1500;
    let lastError: any = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`[generateAccommodationDescriptionFlow] Attempt ${attempt + 1} to call AI model.`);
        const {output} = await prompt(input);
        console.log(`[generateAccommodationDescriptionFlow] AI model call successful on attempt ${attempt + 1}.`);
        return output!;
      } catch (error: any) {
        lastError = error;
        if (error.message && error.message.includes("503 Service Unavailable")) {
          if (attempt < MAX_RETRIES) {
            console.warn(`[generateAccommodationDescriptionFlow] AI model overloaded (503). Retrying in ${RETRY_DELAY_MS / 1000}s (Attempt ${attempt + 1}/${MAX_RETRIES + 1})...`);
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS * (attempt + 1) )); // Increasing delay
          } else {
            console.error(`[generateAccommodationDescriptionFlow] AI model overloaded (503). Max retries reached. Error: ${error.message}`);
            break;
          }
        } else {
          console.error(`[generateAccommodationDescriptionFlow] Non-retryable error during AI call: ${error.message}`);
          throw error;
        }
      }
    }
    console.error(`[generateAccommodationDescriptionFlow] Throwing last error after retries: ${lastError.message}`);
    throw lastError;
  }
);
