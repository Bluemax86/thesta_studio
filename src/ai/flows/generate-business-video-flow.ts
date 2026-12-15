
'use server';

import { ai, videoModel } from '@/ai/genkit';
import { z } from 'zod';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db, storage } from '@/lib/firebase';
import type { Business } from '@/lib/types';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { MediaPart } from 'genkit';

const GenerateBusinessVideoInputSchema = z.object({
  businessId: z.string().describe('The ID of the business to generate a video for.'),
  prompt: z.string().describe('The user-provided prompt for the video content.'),
});
export type GenerateBusinessVideoInput = z.infer<typeof GenerateBusinessVideoInputSchema>;

const GenerateBusinessVideoOutputSchema = z.object({
  videoUrl: z.string().optional(),
  error: z.string().optional(),
});
export type GenerateBusinessVideoOutput = z.infer<typeof GenerateBusinessVideoOutputSchema>;


async function downloadAndPrepareImage(url: string): Promise<{bytesBase64Encoded: string, mimeType: string} | null> {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            console.error(`Failed to fetch image: ${response.statusText} for URL: ${url}`);
            return null;
        }
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.startsWith('image/')) {
            console.error(`Invalid content type for image: ${contentType}`);
            return null;
        }
        const buffer = await response.arrayBuffer();
        const base64 = Buffer.from(buffer).toString('base64');
        return { bytesBase64Encoded: base64, mimeType: contentType };
    } catch (error) {
        console.error("Error downloading or converting image:", error);
        return null;
    }
}


export async function generateBusinessVideo(input: GenerateBusinessVideoInput): Promise<GenerateBusinessVideoOutput> {
    return generateBusinessVideoFlow(input);
}

const generateBusinessVideoFlow = ai.defineFlow(
  {
    name: 'generateBusinessVideoFlow',
    inputSchema: GenerateBusinessVideoInputSchema,
    outputSchema: GenerateBusinessVideoOutputSchema,
  },
  async ({ businessId, prompt }) => {
    try {
        console.log(`[Flow] Starting video generation for business: ${businessId}`);

        const businessDocRef = doc(db, 'businesses', businessId);
        const businessDocSnap = await getDoc(businessDocRef);

        if (!businessDocSnap.exists()) {
            throw new Error('Business not found.');
        }

        const business = businessDocSnap.data() as Business;
        if (!business.imageUrls || business.imageUrls.length <= 1) {
            throw new Error('At least two images are required to generate a video.');
        }

        console.log(`[Flow] Business has ${business.imageUrls.length} images. Preparing for model.`);
        const imageParts: MediaPart[] = [];
        
        for (const url of business.imageUrls) {
            const preparedImage = await downloadAndPrepareImage(url);
            if (preparedImage) {
                 imageParts.push({ media: {url: `data:${preparedImage.mimeType};base64,${preparedImage.bytesBase64Encoded}`, contentType: preparedImage.mimeType}});
            }
        }

        if (imageParts.length <= 1) {
            throw new Error('Could not process enough images to generate a video.');
        }

        console.log(`[Flow] Calling video model (${videoModel}) with ${imageParts.length} images.`);

        const finalPrompt = [
            { text: `Create a cinematic 5-second promotional video based on the following images for a business named "${business.name}". Incorporating the Prompt: ${prompt}` },
            ...imageParts,
        ];
        
        let response;
        const maxRetries = 2; // Total 3 attempts
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                response = await ai.generate({
                    model: videoModel,
                    prompt: finalPrompt,
                    config: {
                        videoFormat: {
                            aspectRatio: '16:9',
                            resolution: '720p',
                        },
                        videoConfig: {
                            task: 'reference_to_video',
                        },
                    },
                });
                break; // Success, exit loop
            } catch (error: unknown) {
                const msg = error instanceof Error ? error.message : String(error);
                if (msg.includes('429') && attempt < maxRetries) {
                    const delay = Math.pow(2, attempt) * 1000; // Exponential backoff: 1s, 2s
                    console.warn(`[Flow] Rate limit hit. Retrying in ${delay}ms... (Attempt ${attempt + 1}/${maxRetries + 1})`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                } else {
                    throw error; // Re-throw if not a retryable error or max retries reached
                }
            }
        }

        if (!response) {
            throw new Error('Video generation did not return a response after multiple retries.');
        }

        let videoPart = response.media
            ? { media: response.media }
            : response.message?.content.find((p) => !!p.media);

        if (!videoPart && response.operation) {
            let operation = response.operation;
            console.log('[Flow] Video generation in progress. Polling for completion...');
            while (!operation.done) {
                await new Promise(resolve => setTimeout(resolve, 5000)); // Poll every 5 seconds
                operation = await ai.checkOperation(operation);
                console.log(`[Flow] Polling... Done: ${operation.done}`);
            }

            if (operation.error) {
                throw new Error(`Video generation failed: ${operation.error.message}`);
            }
            videoPart = operation.output?.message?.content.find((p) => !!p.media);
        }

        if (!videoPart?.media?.url) {
            throw new Error('Generated video not found in the model result.');
        }

        const tempVideoUrl = videoPart.media.url;
        let videoBuffer: ArrayBuffer | Buffer;

        if (tempVideoUrl.startsWith('data:')) {
            console.log('[Flow] Decoding inline generated video...');
            const base64Data = tempVideoUrl.substring(tempVideoUrl.indexOf(',') + 1);
            videoBuffer = Buffer.from(base64Data, 'base64');
        } else {
            console.log('[Flow] Video generated. Downloading from temporary URL...');
            const separator = tempVideoUrl.includes('?') ? '&' : '?';
            const finalUrlToFetch =
                tempVideoUrl.includes('googleapis.com') && !tempVideoUrl.includes('key=')
                    ? `${tempVideoUrl}${separator}key=${process.env.GOOGLE_API_KEY}`
                    : tempVideoUrl;

            const videoResponse = await fetch(finalUrlToFetch);
            if (!videoResponse.ok) {
                throw new Error(`Failed to download generated video: ${videoResponse.statusText}`);
            }
            videoBuffer = await videoResponse.arrayBuffer();
        }

        console.log('[Flow] Video downloaded. Uploading to Firebase Storage...');
        const videoStorageRef = storageRef(storage, `business_videos/${businessId}/promo_video.mp4`);
        const uploadResult = await uploadBytes(videoStorageRef, videoBuffer, { contentType: 'video/mp4' });
        const finalVideoUrl = await getDownloadURL(uploadResult.ref);

        console.log(`[Flow] Video uploaded. URL: ${finalVideoUrl}`);

        await updateDoc(businessDocRef, { videoUrl: finalVideoUrl });
        console.log('[Flow] Business document updated with new video URL.');

        return { videoUrl: finalVideoUrl };

    } catch (error) {
      console.error('[Flow] An error occurred:', error);
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred during video generation.";
      return { error: errorMessage };
    }
  }
);
