
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
// import { firebase } from "@genkit-ai/firebase"; // Temporarily removed due to export issue

// Ensure Firebase app is initialized here if Genkit needs it directly,
// though flows typically import from @/lib/firebase.
// If you need Genkit to be aware of Firebase for auth context or other plugin features,
// you might initialize it here. For now, our flows import db/auth directly.

export const ai = genkit({
  plugins: [
    googleAI(),
    // firebase() // Temporarily removed
  ],
  // model: 'googleai/gemini-2.0-flash', // Model can be specified per-prompt or globally
});
