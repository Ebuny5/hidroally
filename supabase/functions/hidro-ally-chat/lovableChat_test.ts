import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildInput, generateChat, CHAT_MODEL } from "./lovableChat.ts";

Deno.test("continues when the reply hits the token limit", async () => {
  const replies = [
    { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Part one ' }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'skip' }, { text: 'part two.' }] } }] },
  ];
  const text = await generateChat('sys', buildInput([{ role: 'user', content: 'hi' }]), async () => replies.shift()!);
  assertEquals(text, 'Part one part two.');
});

Deno.test("sends PDFs and images as Gemini inline_data parts", () => {
  const pdf = buildInput([{ role: 'user', content: 'read' }], 'AAAA', 'application/pdf')[0].parts[0];
  const img = buildInput([{ role: 'user', content: 'see' }], 'data:image/png;base64,AAAA')[0].parts[0];
  assertEquals('inline_data' in pdf ? pdf.inline_data.mime_type : '', 'application/pdf');
  assertEquals('inline_data' in img ? img.inline_data.mime_type : '', 'image/png');
  assertEquals('inline_data' in img ? img.inline_data.data : '', 'AAAA');
});

Deno.test("chat uses the owner-selected Gemini 3.5 Flash-Lite model", () => {
  assertEquals(CHAT_MODEL, "gemini-3.5-flash-lite");
});
