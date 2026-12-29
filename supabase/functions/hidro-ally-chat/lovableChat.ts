export const CHAT_MODEL = 'gemini-3.5-flash-lite';
export const CHAT_OUTPUT_TOKENS = 8192;
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };
export type ChatInput = { role: 'user' | 'model'; parts: GeminiPart[] };

function decodeBase64Text(rawBase64: string): string {
  const binary = atob(rawBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

const TEXT_DOC_MIMES = new Set([
  'text/plain', 'text/csv', 'text/markdown', 'text/html', 'text/xml',
  'application/xml', 'application/json', 'text/rtf', 'application/rtf',
]);

export function buildInput(
  messages: ChatMessage[],
  attachment?: string,
  mime?: string,
  carriedOver = false,
  attachmentName?: string,
): ChatInput[] {
  return messages.map((message, index) => {
    const text = message.content || 'Please read the attachment.';
    const role: 'user' | 'model' = message.role === 'assistant' ? 'model' : 'user';
    if (!(attachment && message.role === 'user' && index === messages.length - 1)) {
      return { role, parts: [{ text }] };
    }
    const detected = attachment.startsWith('data:') ? attachment.split(';')[0].slice(5) : undefined;
    const type = (mime || detected || 'image/jpeg').toLowerCase();
    const rawBase64 = attachment.includes(',') ? attachment.split(',')[1] : attachment;
    const prefix = carriedOver ? 'The attachment was shared earlier in this conversation. Refer to its contents.\n' : '';

    if (TEXT_DOC_MIMES.has(type)) {
      try {
        const docText = decodeBase64Text(rawBase64).slice(0, 120000);
        const label = attachmentName || 'uploaded document';
        return {
          role: 'user',
          parts: [{
            text: `${prefix}${text}\n\n--- Attached document: ${label} (${type}) ---\n${docText}\n--- End of document ---`,
          }],
        };
      } catch {
        // Fall through to inline_data if decoding ever fails.
      }
    }

    const promptText = prefix + (attachmentName && type === 'application/pdf' ? `[Attached PDF: ${attachmentName}]\n` : '') + text;
    return {
      role: 'user',
      parts: [
        { inline_data: { mime_type: type, data: rawBase64 } },
        { text: promptText },
      ],
    };
  });
}

type GeminiResponse = {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
};

type CallGemini = (systemPrompt: string, contents: ChatInput[]) => Promise<GeminiResponse>;

async function defaultCallGemini(systemPrompt: string, contents: ChatInput[]): Promise<GeminiResponse> {
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) throw new Error('HidroAlly chat is not configured.');
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: CHAT_OUTPUT_TOKENS },
      }),
    },
  );
  if (!response.ok) {
    console.error('Gemini chat error', response.status, await response.text().catch(() => ''));
    if (response.status === 429) throw new Error('HidroAlly is very busy right now. Please try again in a minute.');
    throw new Error('HidroAlly could not complete this reply. Please try again.');
  }
  return await response.json() as GeminiResponse;
}

export async function generateChat(systemPrompt: string, input: ChatInput[], callGemini: CallGemini = defaultCallGemini): Promise<string> {
  let reply = '';
  const history = [...input];
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await callGemini(systemPrompt, history);
    const candidate = result.candidates?.[0];
    const text = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('');
    reply += text;
    const reason = candidate?.finishReason;
    if (!reason || reason === 'STOP') {
      if (!reply.trim()) throw new Error('HidroAlly returned no reply. Please try rephrasing your message.');
      return reply.trim();
    }
    if (reason !== 'MAX_TOKENS') throw new Error('HidroAlly could not finish this reply. Please rephrase your message.');
    history.push(
      { role: 'model', parts: [{ text }] },
      { role: 'user', parts: [{ text: 'Continue exactly where your last response stopped, finishing the explanation and final sentence. Do not repeat earlier text.' }] },
    );
  }
  throw new Error('This reply exceeded the response limit. Please ask about one part at a time.');
}

export function chatEventStream(content: string): string {
  return `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`;
}
