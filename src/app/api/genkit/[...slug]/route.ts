
// src/app/api/genkit/[...slug]/route.ts
import '@/ai/genkit'; // Ensure genkit is initialized FIRST by importing the ai object.
import { genkitNextJSHandler } from '@genkit-ai/next';

// Then import the flows. This ensures that the flows are registered with the ai object initialized above.
import '@/ai/flows/parse-accommodation-request';
import '@/ai/flows/find-accommodations-flow';
import '@/ai/flows/generate-accommodation-description-flow';

export const { GET, POST } = genkitNextJSHandler();

    