/**
 * Downsamples Float32 PCM audio from sourceSampleRate to 16000 Hz
 * and encodes it as little-endian 16-bit PCM base64.
 */
export function float32ToPcm16Base64(
  input: Float32Array,
  sourceSampleRate: number
): string {
  const targetRate = 16000;
  let samples: Float32Array;

  if (sourceSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = sourceSampleRate / targetRate;
    const outputLength = Math.max(1, Math.floor(input.length / ratio));
    samples = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
        count++;
      }
      samples[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
    }
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes 24kHz 16-bit little-endian PCM base64 into an AudioBuffer
 * and schedules gapless playback on the provided 24kHz AudioContext.
 */
export function schedulePcm24kChunk(
  ctx: AudioContext,
  gainNode: GainNode,
  base64Audio: string,
  nextStartTimeRef: { current: number },
  activeSourcesRef: { current: Set<AudioBufferSourceNode> }
) {
  const binary = atob(base64Audio);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const sampleCount = Math.floor(byteLength / 2);
  if (sampleCount === 0) return;

  const view = new DataView(bytes.buffer);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }

  const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
  audioBuffer.copyToChannel(float32, 0);

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(gainNode);

  const now = ctx.currentTime;
  const startAt = Math.max(now + 0.01, nextStartTimeRef.current);
  source.start(startAt);
  nextStartTimeRef.current = startAt + audioBuffer.duration;

  activeSourcesRef.current.add(source);
  source.onended = () => {
    activeSourcesRef.current.delete(source);
  };
}

export function clearScheduledPlayback(
  nextStartTimeRef: { current: number },
  activeSourcesRef: { current: Set<AudioBufferSourceNode> }
) {
  for (const src of activeSourcesRef.current) {
    try {
      src.stop();
    } catch {
      // already stopped
    }
  }
  activeSourcesRef.current.clear();
  nextStartTimeRef.current = 0;
}
