import { buildNarrativeRequest, NARRATIVE_MODEL } from './narrative.ts';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test('report narrative uses the approved Gemini 3.5 Flash-Lite model', () => {
  assert(NARRATIVE_MODEL === 'gemini-3.5-flash-lite', 'Wrong narrative model');
});

Deno.test('report narrative request carries every fact and asks for structured wording only', () => {
  const request = buildNarrativeRequest(['63 flare-up episodes and 6 dry-day records were logged.', 'Area Palms: 45 of 63 episodes (71%).'], ['Palms: Iontophoresis.']);
  const prompt = request.contents[0].parts[0].text;
  assert(prompt.includes('63 flare-up episodes and 6 dry-day records were logged.'), 'A fact was lost');
  assert(prompt.includes('Area Palms: 45 of 63 episodes (71%).'), 'An area fact was lost');
  assert(prompt.includes('Palms: Iontophoresis.'), 'Discussion options were lost');
  assert(request.generationConfig.responseMimeType === 'application/json', 'Structured response required');
  assert(request.generationConfig.responseSchema.required.join(',') === 'narrative,selfCare,doctorQuestions', 'Wrong response shape');
});
