import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { audioMimeType, decodeAudio, readTranscript, STT_MODEL } from "./elevenlabsStt.ts";

Deno.test("speech-to-text uses the ElevenLabs Scribe model", () => {
  assertEquals(STT_MODEL, "scribe_v2");
});

Deno.test("decodes plain base64 and data URLs to the same audio", () => {
  const plain = decodeAudio(btoa("abc"));
  const url = decodeAudio(`data:audio/mp4;codecs=mp4a,${btoa("abc")}`);
  assertEquals(Array.from(plain.bytes), [97, 98, 99]);
  assertEquals(Array.from(url.bytes), [97, 98, 99]);
  assertEquals(plain.mimeType, undefined);
  assertEquals(url.mimeType, "audio/mp4");
});

Deno.test("only audio container types are forwarded", () => {
  assertEquals(audioMimeType("audio/webm;codecs=opus"), "audio/webm");
  assertEquals(audioMimeType("audio/mp4"), "audio/mp4");
  assertEquals(audioMimeType("text/html"), "audio/webm");
  assertEquals(audioMimeType(undefined), "audio/webm");
});

Deno.test("a response without spoken words gives an empty transcript", () => {
  assertEquals(readTranscript({ text: "  My palms are sweating.  " }), "My palms are sweating.");
  assertEquals(readTranscript({ words: [] }), "");
  assertEquals(readTranscript(null), "");
});
