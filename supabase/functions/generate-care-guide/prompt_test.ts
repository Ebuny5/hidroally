import { buildCareGuideRequest, CARE_GUIDE_MODEL, SYSTEM } from './prompt.ts';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test('care guide uses the approved Gemini 3.5 Flash-Lite model', () => {
  assert(CARE_GUIDE_MODEL === 'gemini-3.5-flash-lite', 'Wrong care guide model');
});

Deno.test('care guide request carries the Analytics summary and the owner\'s response shape', () => {
  const analytics = { userCountry: 'Nigeria', pages: [{ pageTitle: 'Face', loggedSubzones: ['Face'], episodePercentage: 70, optionNames: ['Iontophoresis'] }] };
  const request = buildCareGuideRequest(analytics);
  const prompt = request.contents[0].parts[0].text;
  assert(prompt.includes('"userCountry": "Nigeria"'), 'The country was lost');
  assert(prompt.includes('"episodePercentage": 70'), 'A page figure was lost');
  const schema = request.generationConfig.responseSchema;
  assert(schema.required.join(',') === 'patternReading,clinicalEvidenceBullets,dailyCareCards,playbookPages', 'Wrong response shape');
  assert(schema.properties.playbookPages.items.properties.options.items.required.join(',') === 'stepNumber,name,tailoredExplanation,askYourDoctor', 'Wrong option shape');
});

Deno.test('care guide rules keep unlogged body parts, prescriptions and a changed reading out', () => {
  assert(SYSTEM.includes('Never mention or give advice for a body part that is not listed there'), 'Sub-zone grounding rule missing');
  assert(SYSTEM.includes('No medicine names, brand names, doses'), 'Prescribing rule missing');
  assert(SYSTEM.includes('Copy patternReading.classification exactly'), 'Reading rule missing');
  assert(SYSTEM.includes('Never reuse a sentence or a question on two pages'), 'Repetition rule missing');
});

Deno.test('care guide rules keep Analytics figures out of both reading and evidence descriptions and explain the trigger itself', () => {
  assert(SYSTEM.includes('clinicalEvidenceBullets must not repeat them: no "%" sign'), 'Evidence figure rule missing');
  assert(SYSTEM.includes('patternReading.summary must contain no percentages or counts'), 'Reading figure rule missing');
  assert(SYSTEM.includes('at least one in every zoneOverview'), 'Treatment page figures were lost');
  assert(SYSTEM.includes('Do not mention heat, weather or climate unless the trigger is about heat'), 'Trigger mechanism rule missing');
  assert(SYSTEM.includes('at least one to do before meeting the trigger and at least one for the moment it starts'), 'Trigger step rule missing');
});
