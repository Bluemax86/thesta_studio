
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
// import { firebase } from "@genkit-ai/firebase"; // Temporarily removed due to export issue

// Ensure Firebase app is initialized here if Genkit needs it directly,
// though flows typically import from @/lib/firebase.
// If you need Genkit to be aware of Firebase for auth context or other plugin features,
// you might initialize it here. For now, our flows import db/auth directly.

const googleApiKey = process.env.GOOGLE_API_KEY;

if (!googleApiKey) {
  console.warn(
    '[Genkit Config] WARNING: GOOGLE_API_KEY environment variable is not set. ' +
    'The Google AI plugin may not function correctly without it. ' +
    'Please ensure GOOGLE_API_KEY is defined in your .env file.'
  );
} else {
  console.log('[Genkit Config] GOOGLE_API_KEY found, attempting to configure Google AI plugin.');
}

export const ai = genkit({
  plugins: [
    googleAI({ apiKey: googleApiKey }), // Explicitly pass the API key
    // firebase() // Temporarily removed
  ],
  // model: 'googleai/gemini-pro', // Model can be specified per-prompt or globally
});
