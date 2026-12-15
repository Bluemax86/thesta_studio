
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

// IMPORTANT: The GOOGLE_API_KEY must be set in your environment variables.
// In production (Firebase Hosting), this should be configured as a secret.
if (!process.env.GOOGLE_API_KEY) {
  console.warn(
    'GOOGLE_API_KEY is not set. AI features will not work.'
  );
}

export const geminiModel = 'googleai/gemini-3.8-flash';
export const geminiModelTts = 'googleai/gemini-3.8-flash-tts';
export const videoModel = 'googleai/gemini-omni-1.1-flash';
export const veoModel = videoModel;

export const ai = genkit({
  plugins: [
    // The googleAI plugin is configured to use the API key from environment variables.
    googleAI({ apiKey: process.env.GOOGLE_API_KEY }),
  ],
});
