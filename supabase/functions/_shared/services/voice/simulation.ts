import type { StockVoice, VoiceAdapter } from "./index.ts";

const SAMPLE_RATE = 8_000;
/** Speaking pace used to give the silence the length the real speech would have. */
const CHARACTERS_PER_SECOND = 15;

/** 8-bit mono silence. */
export function silentWav(seconds: number): Uint8Array {
  const samples = Math.round(SAMPLE_RATE * seconds);
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, "data");
  view.setUint32(40, samples, true);
  new Uint8Array(buffer, 44).fill(128);
  return new Uint8Array(buffer);
}

const VOICES: StockVoice[] = [
  {
    id: "fr-awa",
    name: "Awa",
    language: "fr",
    gender: "female",
    description: "Voix féminine chaleureuse et posée",
  },
  {
    id: "fr-koffi",
    name: "Koffi",
    language: "fr",
    gender: "male",
    description: "Voix masculine grave et rassurante",
  },
  {
    id: "fr-ines",
    name: "Inès",
    language: "fr",
    gender: "female",
    description: "Voix féminine dynamique et souriante",
  },
  {
    id: "en-grace",
    name: "Grace",
    language: "en",
    gender: "female",
    description: "Voix féminine anglaise, claire",
  },
];

/** Development adapter: silence as long as the text would take to say, costs nothing, calls nothing. */
export function createSimulatedVoiceAdapter(): VoiceAdapter {
  return {
    voices: () => Promise.resolve(VOICES),
    synthesize(request) {
      const seconds = Math.max(0.6, request.text.length / CHARACTERS_PER_SECOND / request.speed);
      return Promise.resolve({
        audio: { data: silentWav(seconds), mimeType: "audio/wav" },
        durationMs: Math.round(seconds * 1000),
      });
    },
    clone() {
      return Promise.resolve({ ref: `simulation-voice-${crypto.randomUUID()}` });
    },
  };
}
