
'use server';
/**
 * @fileOverview Generates an enhanced business description using AI.
 *
 * - generateBusinessDescription - A function that generates the business description.
 * - GenerateBusinessDescriptionInput - The input type for the function.
 * - GenerateBusinessDescriptionOutput - The return type for the function.
 */

import {ai, geminiModel} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateBusinessDescriptionInputSchema = z.object({
  name: z.string().describe('The name of the business.'),
  types: z.array(z.string()).describe('A list of business types (e.g., "restaurant", "bar").'),
  currentDescription: z.string().optional().describe('The current, user-provided description of the business.'),
  userPrompt: z.string().optional().describe('Optional user-provided keywords or specific points to include in the description.'),
});
export type GenerateBusinessDescriptionInput = z.infer<typeof GenerateBusinessDescriptionInputSchema>;

const GenerateBusinessDescriptionOutputSchema = z.object({
  description: z.string().describe('The AI-generated business description.'),
});
export type GenerateBusinessDescriptionOutput = z.infer<typeof GenerateBusinessDescriptionOutputSchema>;

export async function generateBusinessDescription(
  input: GenerateBusinessDescriptionInput
): Promise<GenerateBusinessDescriptionOutput> {
  return generateBusinessDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateBusinessDescriptionPrompt',
  model: geminiModel,
  input: {schema: GenerateBusinessDescriptionInputSchema},
  output: {schema: GenerateBusinessDescriptionOutputSchema},
  prompt: `You are an expert copywriter specializing in creating compelling descriptions for local businesses.
Your task is to enhance the provided business description. If the current description is short or just keywords, expand it into a full, inviting description.
If the description is already good, refine and polish it to make it even more appealing to customers.

Business Details:
Name: {{name}}
Type(s): {{#each types}}{{this}}{{#unless @last}}, {{/unless}}{{/each}}

Original Description/Keywords:
"{{#if currentDescription}}{{currentDescription}}{{else}}No description provided.{{/if}}"

{{#if userPrompt}}
User's specific focus/keywords to incorporate: "{{userPrompt}}"
{{/if}}

Generate a description that is approximately 2-3 paragraphs long.
- Use an engaging and welcoming tone.
- Highlight the unique aspects suggested by the name, type, and keywords.
- Weave the business types naturally into the text.
- Do not use bullet points or lists.
- Do not include a direct call to action like "Visit us now!".
- Ensure the output is a single, well-written block of text.
`,
});

const generateBusinessDescriptionFlow = ai.defineFlow(
  {
    name: 'generateBusinessDescriptionFlow',
    inputSchema: GenerateBusinessDescriptionInputSchema,
    outputSchema: GenerateBusinessDescriptionOutputSchema,
  },
  async (input) => {
    const {output} = await prompt(input);
    if (!output) {
      throw new Error("The AI model did not return a description.");
    }
    return output;
  }
);
