let audioContext: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let onEndedCallback: (() => void) | null = null;

export function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export async function stopAudio() {
  if (source) {
    source.onended = null; 
    source.stop();
    source.disconnect();
    source = null;
  }
  if (audioContext) {
    if (audioContext.state !== 'closed') {
      await audioContext.close();
    }
    audioContext = null;
  }
  onEndedCallback = null;
}


export async function playAudio(base64Audio: string, onEnded: () => void): Promise<void> {
    await stopAudio();

    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000
    });
    
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }

    const outputNode = audioContext.createGain();
    outputNode.connect(audioContext.destination);

    onEndedCallback = onEnded;

    const decodedBytes = decode(base64Audio);
    const audioBuffer = await decodeAudioData(decodedBytes, audioContext, 24000, 1);
    
    source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outputNode);
    
    source.onended = () => {
        if (onEndedCallback) {
            onEndedCallback();
        }
        stopAudio();
    };
    source.start();
}

export function pauseAudio() {
    if (audioContext?.state === 'running') {
        audioContext.suspend();
    }
}

export function resumeAudio() {
    if (audioContext?.state === 'suspended') {
        audioContext.resume();
    }
}

export function formatBytes(bytes: number, decimals = 1): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}