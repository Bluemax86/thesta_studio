
import { config } from 'dotenv';
config({ path: '../../.env' }); // Load .env file from the project root

import '@/ai/flows/parse-accommodation-request.ts';
import '@/ai/flows/find-accommodations-flow.ts';
import '@/ai/flows/generate-accommodation-description-flow.ts';
