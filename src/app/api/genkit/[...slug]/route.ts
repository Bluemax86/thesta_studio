
// src/app/api/genkit/[...slug]/route.ts
import { genkitNextJSHandler } from '@genkit-ai/next';
import '@/ai/genkit'; // Ensure genkit is initialized
import '@/ai/flows/parse-accommodation-request';
import '@/ai/flows/find-accommodations-flow';
import '@/ai/flows/generate-accommodation-description-flow';

export const { GET, POST } = genkitNextJSHandler();
