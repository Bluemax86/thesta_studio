
import path from 'node:path'; // Import the 'path' module
import { config as dotenvConfig, type DotenvConfigOutput } from 'dotenv';

// Construct an absolute path to the .env file in the project root
// __dirname in an ES module context (when using tsx) might refer to the current file's directory.
// We assume dev.ts is in src/ai/, so two levels up is the project root.
const projectRoot = path.resolve(__dirname, '..', '..');
const envPath = path.join(projectRoot, '.env');

console.log(`[Genkit Dev] Attempting to load .env file from: ${envPath}`);

const result: DotenvConfigOutput = dotenvConfig({ path: envPath });

if (result.error) {
  console.error('[Genkit Dev] Error loading .env file:', result.error);
} else {
  console.log(`[Genkit Dev] .env file loaded successfully. Variables found: ${Object.keys(result.parsed || {}).length}`);
  if (Object.keys(result.parsed || {}).length > 0) {
    // For debugging, you might want to see which keys were loaded, but avoid logging actual secret values.
    // console.log('[Genkit Dev] Parsed .env variable keys:', Object.keys(result.parsed || {}));
  } else {
    console.warn('[Genkit Dev] .env file was found and loaded, but it appears to be empty or only contains comments.');
  }
}

// Now, import other Firebase-dependent modules AFTER dotenv has had a chance to load.
// Ensure these imports happen after the dotenv configuration.
import '@/ai/flows/parse-accommodation-request'; // .ts extension is usually not needed for module imports
import '@/ai/flows/find-accommodations-flow';
import '@/ai/flows/generate-accommodation-description-flow';
