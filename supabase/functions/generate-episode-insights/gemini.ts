export const EPISODE_MODEL = 'gemini-3.5-flash-lite';

export function buildGeminiRequest(system: string, prompt: string) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          emotionalSupport: { type: 'STRING' },
          clinicalAnalysis: { type: 'STRING' },
          immediateRelief: { type: 'ARRAY', items: { type: 'STRING' } },
          lifestyleModifications: { type: 'ARRAY', items: { type: 'STRING' } },
          medicalAttention: { type: 'STRING' },
        },
        required: ['emotionalSupport', 'clinicalAnalysis', 'immediateRelief', 'lifestyleModifications', 'medicalAttention'],
      },
    },
  };
}

export { readGeminiText } from '../_shared/geminiText.ts';
