/**
 * Apna Credit · voice level helpers for VoiceSphere.
 * Pass the returned analyser to <VoiceSphere analyser={...} />.
 * Browser speechSynthesis exposes no audio, so leave analyser empty there:
 * the sphere then uses its built-in speech envelope while speaking.
 */

/** Mic → analyser. Pass the stream you already record from (Sarvam / Web Speech) to avoid a second prompt. */
export async function createMicAnalyser(
  stream?: MediaStream,
): Promise<{ analyser: AnalyserNode; stop: () => void }> {
  const media =
    stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    }));
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(media);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;
  src.connect(analyser); // not to destination: no echo
  return {
    analyser,
    stop: () => {
      src.disconnect();
      if (!stream) media.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}

/**
 * TTS <audio> element → analyser (ElevenLabs / Sarvam audio played through an element).
 * Browsers allow createMediaElementSource once per element, so create one <audio> for the
 * whole call and reuse it. Use blob: URLs or crossOrigin="anonymous", or the level reads as silence.
 */
export function createPlaybackAnalyser(
  audio: HTMLAudioElement,
  ctx: AudioContext = new AudioContext(),
): { analyser: AnalyserNode; ctx: AudioContext } {
  const src = ctx.createMediaElementSource(audio);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.5;
  src.connect(analyser);
  analyser.connect(ctx.destination); // keep it audible
  return { analyser, ctx };
}
