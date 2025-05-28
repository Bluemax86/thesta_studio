
console.log("--- src/ai/dev.ts starting execution ---");

import path from 'node:path'; // Import the 'path' module
import { config as dotenvConfig, type DotenvConfigOutput } from 'dotenv';

// Construct an absolute path to the .env file in the project root
// __dirname in an ES module context (when using tsx) might refer to the current file's directory.
// We assume dev.ts is in src/ai/, so two levels up is the project root.
const projectRoot = path.resolve(__dirname, '..', '..');
const envPath = path.join(projectRoot, '.env');

console.log(`[Genkit Dev] Attempting to load .env file from: ${envPath}`);

try {
  const result: DotenvConfigOutput = dotenvConfig({ path: envPath, debug: process.env.DEBUG === 'true' });

  if (result.error) {
    console.error('[Genkit Dev] Error loading .env file:', result.error);
    if (result.error.message.includes('ENOENT')) {
      console.error(`[Genkit Dev] Critical: .env file not found at path: ${envPath}. Please ensure it exists.`);
    }
  } else {
    if (result.parsed && Object.keys(result.parsed).length > 0) {
      console.log(`[Genkit Dev] .env file loaded successfully. Variables found: ${Object.keys(result.parsed).length}`);
      // console.log('[Genkit Dev] Parsed .env variable keys:', Object.keys(result.parsed)); // Optionally log keys for deep debug
    } else {
      console.warn(`[Genkit Dev] .env file was found and loaded, but it appears to be empty, only contains comments, or dotenv parsing failed silently. Path: ${envPath}`);
    }
  }
} catch (e) {
    console.error('[Genkit Dev] EXCEPTION during dotenvConfig call:', e);
}

// Now, import other Firebase-dependent modules AFTER dotenv has had a chance to load.
// Ensure these imports happen after the dotenv configuration.
console.log("[Genkit Dev] Proceeding to import AI flows...");

import '@/ai/flows/parse-accommodation-request';
import '@/ai/flows/find-accommodations-flow';
import '@/ai/flows/generate-accommodation-description-flow';

console.log("[Genkit Dev] AI flows imported.");
