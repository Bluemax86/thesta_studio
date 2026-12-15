
'use server';

import {ai, geminiModelTts} from '@/ai/genkit';
import wav from 'wav';

async function toWav(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    const bufs: Buffer[] = [];
    writer.on('error', reject);
    writer.on('data', (d: Buffer) => {
      bufs.push(d);
    });
    writer.on('end', () => {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
}

function prepareSpeechText(text: string): string {
  // Replace inline pronunciation hints like "Caye(pronounced kee)" with the spoken form
  // and pronounce Belizean "Caye" as "Key" since Gemini 3.8 TTS reads text verbatim.
  return text
    .replace(/\b[^\s()]+\(\s*pronounced\s+([^)]+)\)/gi, '$1')
    .replace(/\bCaye\b/gi, 'Key');
}

export async function generateSpeech(
  text: string,
  voiceName: string
): Promise<string> {
  const prompt = prepareSpeechText(text);

  try {
    const {media} = await ai.generate({
      model: geminiModelTts,
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {prebuiltVoiceConfig: {voiceName: voiceName}},
        },
        audioFormat: {
          mimeType: 'audio/l16',
          sampleRate: 24000,
        },
      },
      prompt: prompt,
    });

    if (media?.url) {
      const audioBytes = Buffer.from(
        media.url.substring(media.url.indexOf(',') + 1),
        'base64'
      );
      const isAlreadyWav =
        media.contentType === 'audio/wav' ||
        audioBytes.subarray(0, 4).toString('ascii') === 'RIFF';
      if (isAlreadyWav) {
        return audioBytes.toString('base64');
      }
      const wavBase64 = await toWav(audioBytes);
      return wavBase64;
    } else {
      // This can happen if the model's response is blocked or doesn't contain audio.
      throw new Error(
        'No audio data received from the API. The request may have been blocked for safety reasons.'
      );
    }
  } catch (error) {
    console.error('Error generating speech:', error);
    if (error instanceof Error) {
      // Attempt to parse a more specific error message if one exists.
      let detail = error.message;
      try {
        const parsed = JSON.parse(detail);
        if (parsed.error && parsed.error.message) {
          detail = parsed.error.message;
        }
      } catch (e) {
        // Not a JSON error message, use as is.
      }
      throw new Error(`Failed to generate audio: ${detail}`);
    }
    throw new Error('Failed to generate audio due to an unknown error.');
  }
}
