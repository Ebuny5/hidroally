// ElevenLabs Speech-to-Text (Scribe). Shared by HidroAlly voice input and episode voice logging.

export const STT_MODEL = "scribe_v2";
const STT_URL = "https://api.elevenlabs.io/v1/speech-to-text";
const STT_TIMEOUT_MS = 45_000;
/** About 15 MB of audio — far above a spoken episode, well below the function's memory. */
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

/** Decodes plain base64 or a data URL; returns the bytes and the MIME type the data URL named. */
export function decodeAudio(input: string): { bytes: Uint8Array; mimeType?: string } {
  const dataUrl = /^data:([^;,]+)[^,]*,(.*)$/s.exec(input);
  const bin = atob((dataUrl ? dataUrl[2] : input).replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mimeType: dataUrl?.[1] };
}

/** Only audio/video container types reach ElevenLabs; anything else is sent as webm. */
export function audioMimeType(value: unknown): string {
  const base = typeof value === "string" ? value.split(";")[0].trim().toLowerCase() : "";
  return /^(audio|video)\/[a-z0-9.+-]+$/.test(base) ? base : "audio/webm";
}

/** Reads the spoken words from an ElevenLabs response; empty when there are none. */
export function readTranscript(data: unknown): string {
  const text = (data as { text?: unknown } | null)?.text;
  return typeof text === "string" ? text.trim() : "";
}

/** Transcribes one recording. Throws with the provider status, never with the audio or the key. */
export async function transcribeSpeech(bytes: Uint8Array, mimeType?: string): Promise<string> {
  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY not configured");

  const type = audioMimeType(mimeType);
  const form = new FormData();
  form.append("file", new Blob([bytes as BlobPart], { type }), `speech.${type.split("/")[1].replace("x-", "")}`);
  form.append("model_id", STT_MODEL);
  // The app and its area/trigger tagging are English; a fixed language keeps short clips accurate.
  form.append("language_code", "eng");
  form.append("tag_audio_events", "false");

  const res = await fetch(STT_URL, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form,
    signal: AbortSignal.timeout(STT_TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`ElevenLabs speech-to-text failed [${res.status}]: ${detail}`);
  }
  return readTranscript(await res.json());
}
