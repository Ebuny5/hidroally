/** Text of a complete Gemini answer; blocked or truncated answers and reasoning parts yield ''. */
export function readGeminiText(payload: { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[] }) {
  const candidate = payload.candidates?.[0];
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') return '';
  return candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('') ?? '';
}
