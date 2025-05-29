
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

// Ensure Firebase app is initialized here if Genkit needs it directly,
// though flows typically import from @/lib/firebase.

const apiKey = process.env.GOOGLE_API_KEY;

if (!apiKey) {
  console.warn(
    `[Genkit Config] WARNING: GOOGLE_API_KEY environment variable is not set. ` +
    'The Google AI plugin may not function correctly without it. ' +
    'Please ensure it is defined in your .env file.'
  );
} else {
  console.log(`[Genkit Config] Using API key from GOOGLE_API_KEY to configure Google AI plugin.`);
}

export const ai = genkit({
  plugins: [
    googleAI({ apiKey: apiKey }), // Explicitly pass the API key
  ],
  // model: 'googleai/gemini-pro', // Model can be specified per-prompt or globally
});

// The configureGenkit call and its default export have been removed
// as it was causing a "configureGenkit is not a function" error.
// The primary 'ai' instance above is self-contained with its plugin configuration.
// Global settings like logLevel, if needed by Genkit CLI, might be configured
// differently or in a genkit.config.ts file if required by specific Genkit tooling.
