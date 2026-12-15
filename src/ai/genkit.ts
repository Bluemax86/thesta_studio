
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

// IMPORTANT: The GOOGLE_API_KEY must be set in your environment variables.
// In production (Firebase Hosting), this should be configured as a secret.
if (!process.env.GOOGLE_API_KEY) {
  console.warn(
    'GOOGLE_API_KEY is not set. AI features will not work.'
  );
}

export const geminiModel = 'googleai/gemini-2.5-flash';
export const geminiModelTts = 'googleai/gemini-2.5-flash-preview-tts';
export const veoModel = 'googleai/veo-2.0-generate-001';

export const ai = genkit({
  plugins: [
    // The googleAI plugin is configured to use the API key from environment variables.
    googleAI({ apiKey: process.env.GOOGLE_API_KEY }),
  ],
});
