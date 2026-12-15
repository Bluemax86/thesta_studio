
// The dotenv/config module will be preloaded via the --require flag in package.json scripts,
// so explicit dotenv.config() calls are removed from here.
// It will automatically load the .env file from the project root.

console.log("--- src/ai/dev.ts starting execution ---");

// Now, import other Firebase-dependent modules AFTER dotenv has had a chance to load.
// Ensure these imports happen after the dotenv configuration.
console.log("[Genkit Dev] Proceeding to import AI flows...");

// These imports register the flows with Genkit when `genkit start` is run.
// They are also imported by the Next.js API route handler.
import '@/ai/flows/parse-business-search-flow';
import '@/ai/flows/generate-business-description-flow';
import '@/ai/flows/generate-business-video-flow';
import '@/ai/flows/parse-business-voice-flow';
import '@/ai/flows/generate-business-audio-flow';


console.log("[Genkit Dev] AI flows imported.");
