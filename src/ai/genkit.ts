
import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';
import { firebase } from "@genkit-ai/firebase/plugin"; // For potential future use like auth context

// Ensure Firebase app is initialized here if Genkit needs it directly,
// though flows typically import from @/lib/firebase.
// If you need Genkit to be aware of Firebase for auth context or other plugin features,
// you might initialize it here. For now, our flows import db/auth directly.

export const ai = genkit({
  plugins: [
    googleAI(),
    firebase() // Add firebase plugin if you plan to use Genkit's Firebase integrations
  ],
  // model: 'googleai/gemini-2.0-flash', // Model can be specified per-prompt or globally
});
