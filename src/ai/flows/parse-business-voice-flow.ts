
'use server';
/**
 * @fileOverview Transcribes audio and parses the resulting text into structured business information using AI.
 *
 * - parseBusinessInfo - Main function to call.
 * - ParseBusinessInfoInput - The input type for the function.
 * - ParseBusinessInfoOutput - The return type for the function.
 */

import {ai, geminiModel} from '@/ai/genkit';
import { ParseBusinessInfoInputSchema, ParseBusinessInfoOutputSchema, type ParseBusinessInfoInput, type ParseBusinessInfoOutput } from '@/lib/types';


// Main exported function (Server Action)
export async function parseBusinessInfo(
  input: ParseBusinessInfoInput
): Promise<ParseBusinessInfoOutput> {
  return parseBusinessInfoFlow(input);
}


const parseBusinessInfoFlow = ai.defineFlow(
  {
    name: 'parseBusinessInfoFlow',
    inputSchema: ParseBusinessInfoInputSchema,
    outputSchema: ParseBusinessInfoOutputSchema,
  },
  async ({ audioDataUri }) => {
    if (!audioDataUri) {
      return {};
    }

    // Step 1: Transcribe the audio
    const transcriptionResult = await ai.generate({
      model: geminiModel, 
      prompt: [
        { text: "Transcribe this audio recording of a user describing their business." },
        { media: { url: audioDataUri } },
      ],
    });

    const transcript = transcriptionResult.text;
    console.log("[parseBusinessInfoFlow] Transcription result:", transcript);

    if (!transcript?.trim()) {
      return {}; // No speech detected or empty transcript
    }
    
    // Step 2: Parse the transcript into structured data
    const parsingPrompt = `You are an intelligent assistant that parses unstructured text into structured business information.
    The user will provide a transcript of them speaking. Extract the business name, description, hours of operation, and contact information.
    - For hours, if a range of days is mentioned (e.g., 'Monday to Friday' or 'weekdays' from 9am to 5pm), apply the hours '09:00' to '17:00' to each individual day and set enabled to true.
    - For days not mentioned or explicitly stated as closed, set 'enabled' to false. Convert all times to 24-hour format (HH:mm).
    - For contact info, identify the type (phone, email, whatsapp, website, facebook) and the value.
    - Populate all fields in the JSON schema as accurately as possible.
    - If a field is not mentioned do not populate it.
    
    Transcript:
    "${transcript}"
    `;

    const llmResponse = await ai.generate({
      model: geminiModel,
      prompt: parsingPrompt,
      config: {
        temperature: 0.1,
      },
      output: {
        format: 'json',
        schema: ParseBusinessInfoOutputSchema,
      },
    });

    const structuredOutput = llmResponse.output;
    if (!structuredOutput) {
        throw new Error("AI did not return a structured response from the transcript.");
    }
    
    return structuredOutput;
  }
);
