
import { config } from 'dotenv';
config();

import '@/ai/flows/parse-accommodation-request.ts';
import '@/ai/flows/find-accommodations-flow.ts';
import '@/ai/flows/generate-accommodation-description-flow.ts'; // Add new flow
