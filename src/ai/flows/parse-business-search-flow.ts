
'use server';
/**
 * @fileOverview Parses a natural language business search query to extract relevant business types.
 *
 * - parseBusinessSearch - Main function to call.
 * - ParseBusinessSearchInput - Input type.
 * - ParseBusinessSearchOutput - Output type.
 */

import {ai, geminiModel} from '@/ai/genkit';
import {z} from 'genkit';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const ParseBusinessSearchInputSchema = z.object({
  query: z.string().describe('The natural language query for a business search.'),
});
export type ParseBusinessSearchInput = z.infer<typeof ParseBusinessSearchInputSchema>;

const ParseBusinessSearchOutputSchema = z.object({
  businessTypes: z.array(z.string()).optional().describe('A list of relevant business types extracted from the query.'),
  otherKeywords: z.array(z.string()).optional().describe('A list of other specific keywords from the query (e.g., names, locations, specific items).'),
});
export type ParseBusinessSearchOutput = z.infer<typeof ParseBusinessSearchOutputSchema>;

// Main exported function (Server Action)
export async function parseBusinessSearch(input: ParseBusinessSearchInput): Promise<ParseBusinessSearchOutput> {
  return parseBusinessSearchFlow(input);
}


const parseBusinessSearchFlow = ai.defineFlow(
  {
    name: 'parseBusinessSearchFlow',
    inputSchema: ParseBusinessSearchInputSchema,
    outputSchema: ParseBusinessSearchOutputSchema,
  },
  async ({ query }) => {
    console.log(`[parseBusinessSearchFlow] Received query: "${query}"`);

    // Fetch available business types and their synonyms from Firestore
    let availableBusinessTypes: { name: string, synonyms: string[] }[] = [];
    try {
        const businessTypeDocRef = doc(db, 'systemVariables', 'businessType');
        const businessTypeDocSnap = await getDoc(businessTypeDocRef);
        if (businessTypeDocSnap.exists()) {
            const data = businessTypeDocSnap.data();
            // Ensure data.type is an array and items have a name property
            if (Array.isArray(data.type)) {
                 availableBusinessTypes = data.type.map((t: { name: string; synonyms?: string[] }) => ({
                    name: t.name.toLowerCase(),
                    synonyms: Array.isArray(t.synonyms) ? t.synonyms.map(s => s.toLowerCase()) : []
                }));
            }
            console.log(`[parseBusinessSearchFlow] Fetched available business types and synonyms:`, availableBusinessTypes);
        } else {
            console.warn('[parseBusinessSearchFlow] "businessType" document not found in "systemVariables".');
        }
    } catch (error) {
        console.error('[parseBusinessSearchFlow] Error fetching business types from Firestore:', error);
        // Continue without business types if Firestore fetch fails
    }
    
    // Format the types and synonyms for the prompt
    const typesForPrompt = availableBusinessTypes.length > 0
      ? availableBusinessTypes.map(t => {
          const synonymsText = t.synonyms.length > 0 ? ` (synonyms: ${t.synonyms.join(', ')})` : '';
          return `'${t.name}'${synonymsText}`;
        }).join('\n- ')
      : '(none loaded)';
    
    console.log('[parseBusinessSearchFlow] typesForPrompt:', typesForPrompt);


    const prompt = `You are an expert search query interpreter for a local business directory.
Your task is to analyze a user's natural language query and extract the specific business types and other keywords that can be used to filter a list of businesses.

The available business types and their synonyms are:
- ${typesForPrompt}

Your response must only include business types from this list (do not include the synonyms in the output). Use the synonyms to help you map user queries to the correct business type. For example, if a user searches for "cafe", you should identify 'food' as the businessType because 'cafe' is a synonym for 'food'.

Analyze the user's query and identify:
1.  'businessTypes': Which of the available business types best match the user's intent? If the user says "food and drinks", you should identify 'restaurant' and 'bar' as relevant types.
2.  'otherKeywords': Any other specific nouns or proper names that are not business types, which could be used for a keyword search (e.g., a specific business name like "Salty Siren", a product like "coffee", or a feature like "live music").

User Query: "${query}"

Return a JSON object with your analysis. For example, for the query "find me a cafe that serves coffee", the output should be:
{
  "businessTypes": ["food"],
  "otherKeywords": ["coffee"]
}

For the query "where can I find a gift shop called The Coral Reef", the output should be:
{
  "businessTypes": ["gift shop"],
  "otherKeywords": ["The Coral Reef"]
}
`;

    const llmResponse = await ai.generate({
      prompt: prompt,
      model: geminiModel,
      output: {
        format: 'json',
        schema: ParseBusinessSearchOutputSchema,
      },
      config: {
        temperature: 0.1, // Lower temperature for more deterministic output
      },
    });

    const structuredOutput = llmResponse.output;
    console.log(`[parseBusinessSearchFlow] AI structured output:`, structuredOutput);
    
    // Fallback: if AI returns no types but there are keywords, treat the original query as keywords
    if (!structuredOutput?.businessTypes?.length && !structuredOutput?.otherKeywords?.length && query.trim()) {
        return {
            otherKeywords: query.trim().toLowerCase().split(/\s+/).filter(Boolean)
        }
    }

    return structuredOutput || { businessTypes: [], otherKeywords: [] };
  }
);
