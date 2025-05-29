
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
  startDate: z.string().optional().describe('The desired check-in date in ISO 8601 format (YYYY-MM-DD). Example: "2025-06-01".'),
  endDate: z.string().optional().describe('The desired check-out date in ISO 8601 format (YYYY-MM-DD). Example: "2025-06-30".'),
  maximumNumberOfDays: z.number().int().min(1).optional().describe('The minimum duration of stay in days. Example: 4 for "4 nights".'),
  minimumNumberOfDays: z.number().int().min(1).optional().describe('The maximum duration of stay in days. Example: 4 for "4 nights".'),
  numberOfAdults: z.number().int().min(1).optional().describe('The number of numberOfAdults. Example: 2.'),
  children: z.number().int().min(0).optional().describe('The number of children.'), // Kept from previous schema
  amenities: z.array(z.string()).optional().describe('A list of amenities requested by the user (e.g., Pool, Spa). Capitalize the first letter of each amenity.'),
  bedrooms: z.number().int().min(1).optional().describe('The desired number of bedrooms.'),
  typeOfAccommodation: z.string().optional().describe('The type of accommodation requested (e.g., Villa, Cabin).'), // Added as per user request to match Gemini output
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
  5.  Number of numberOfAdults: The number of numberOfAdults for the booking.
  6.  Number of Children: The number of children. (Omit if not specified)
  7.  Amenities: A list of amenities requested by the user (e.g., Pool, WiFi, Kitchen). Capitalize the first letter of each amenity.
  8.  Bedrooms Requested: The desired number of bedrooms. (Omit if not specified)
  9.  Type of Accommodation: The type of accommodation, if specified (e.g., Villa, Cabin, Condo). (Omit if not specified)

  Example User Request: "Show me all accommodations for 2 people for the month of June for 4 nights, that has a pool"
  Expected AI Output based on the example (assuming current year before June):
  {
    "startDate": "CURRENT_YEAR-06-01",
    "endDate": "CURRENT_YEAR-06-05", // Calculated: June 1 + 4 nights = check-out June 5
    "maximumNumberOfDays": 4,
    "minimumNumberOfDays": 4,
    "numberOfAdults": 2,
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
    console.log('[Input prompt', input.request);
    const parsedData = await ai.generate({
      model: 'googleai/gemini-1.5-flash-latest',
      prompt: `You are an expert reservation agent. Your task is to extract information from a natural language prompt to enable an accommodation reservation search.
      
      Extract the following components:
      - 'startDate': The start date of the stay in 'YYYY-MM-DD' format. If only a month is provided, assume the first day of that month for the current year.
      - 'endDate': The end date of the stay in 'YYYY-MM-DD' format. If only a month is provided, assume the last day of that month for the current year.
      - 'maximumNumberOfDays': The maximum duration of the stay in nights.
      - 'minimumNumberOfDays': The minimum duration of the stay in nights.
      - 'numberOfAdults': The number of adults.
      - 'typeOfAccommodation': The type of accommodation (e.g., "hotel", "apartment", "villa").
      - 'amenities': A list of amenities (e.g., "pool", "spa", "wifi").
      - 'bedroomsRequested': The number of bedrooms requested.
      
      If a piece of information is not provided in the prompt, omit it from the output.
      
      Return the extracted information as a JSON object.
      
      Here are a few examples:
      
      Prompt: "Show me all accommodations for 2 people for the month of June for a 4 nights, that has a pool and spa"
      JSON:
      {
        "startDate": "2025-06-01",
        "endDate": "2025-06-30",
        "maximumNumberOfDays": 4,
        "minimumNumberOfDays": 4,
        "numberOfAdults": 2,
        "amenities": ["pool", "spa"]
      }

      Prompt: "I need a 3-bedroom villa for 6 adults in July for at least 7 days with a private beach access"
      JSON:
      {
        "startDate": "2025-07-01",
        "endDate": "2025-07-31",
        "minimumNumberOfDays": 7,
        "numberOfAdults": 6,
        "typeOfAccommodation": "villa",
        "amenities": ["private beach access"],
        "bedroomsRequested": 3
      }
      
      Prompt: "Looking for a hotel for 1 person next weekend"
      JSON:
      {
        "startDate": "2025-05-30",
        "endDate": "2025-06-02",
        "numberOfAdults": 1,
        "typeOfAccommodation": "hotel"
      }
      
      Prompt: "${input.request}"
      JSON:
      `,
      output: {
        format: 'json',
      },
      config: {
        temperature: 0, // Keep temperature low for factual extraction
      },
    });

    // The LLM's response is expected to be a JSON string.
    const jsonResponse = parsedData.text;
    const parsedObject = JSON.parse(jsonResponse);
    console.log('[JSON Response]', jsonResponse );

    // Validate the parsed object against the schema
    console.log('[parseAccommodationRequestFlow]', ParseAccommodationRequestOutputSchema.parse(parsedObject) );
    return ParseAccommodationRequestOutputSchema.parse(parsedObject);
  }
  
);
