
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
// import { firebase } from "@genkit-ai/firebase"; // Temporarily removed due to export issue

// Ensure Firebase app is initialized here if Genkit needs it directly,
// though flows typically import from @/lib/firebase.
// If you need Genkit to be aware of Firebase for auth context or other plugin features,
// you might initialize it here. For now, our flows import db/auth directly.

let apiKey = process.env.GEMINI_API_KEY;
let apiKeySource = "GEMINI_API_KEY";

if (!apiKey) {
  apiKey = process.env.GOOGLE_API_KEY;
  apiKeySource = "GOOGLE_API_KEY";
}

if (!apiKey) {
  console.warn(
    `[Genkit Config] WARNING: Neither GEMINI_API_KEY nor GOOGLE_API_KEY environment variable is set. ` +
    'The Google AI plugin may not function correctly without it. ' +
    'Please ensure one of these is defined in your .env file.'
  );
} else {
  console.log(`[Genkit Config] Using API key from ${apiKeySource} to configure Google AI plugin.`);
}

export const ai = genkit({
  plugins: [
    googleAI({ apiKey: apiKey }), // Explicitly pass the API key
    // firebase() // Temporarily removed
  ],
  // model: 'googleai/gemini-pro', // Model can be specified per-prompt or globally
});
