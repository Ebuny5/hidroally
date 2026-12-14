// Wording for the Care Guide: pattern summary, evidence lines, the two daily care
// cards and the treatment discussion pages. The app calculates every figure, decides
// the reading and chooses the pages and options; this function only words them.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { getRequestUser } from '../_shared/requireUser.ts';
import { readGeminiText } from '../_shared/geminiText.ts';
import { buildCareGuideRequest, CARE_GUIDE_MODEL } from './prompt.ts';

const clean = (v: string) => v.replace(/[\u0000-\u001f]/g, ' ').trim();
const line = (max: number) => z.string().max(max).transform(clean).pipe(z.string().min(1));
const percent = z.number().int().min(0).max(100);
const RequestSchema = z.object({
  userCountry: line(80).nullable(),
  episodes: z.number().int().min(4).max(100000),
  typicalHDSS: z.number().int().min(1).max(4).nullable(),
  dryDaysCount: z.number().int().min(0).max(100000),
  peakWindow: line(120).nullable(),
  classification: line(200),
  confidence: z.enum(['early', 'moderate', 'strong']),
  appReading: line(600),
  appEvidence: z.array(line(400)).max(6),
  topTriggers: z.array(z.object({ name: line(80), percentage: percent })).max(5),
  primaryTrigger: line(80).nullable(),
  primaryArea: line(80).nullable(),
  // Optional so a browser still running an earlier version of the app keeps getting its guide.
  topAreas: z.array(z.object({ name: line(80), percentage: percent })).max(3).default([]),
  pages: z.array(z.object({
    pageTitle: line(80), loggedSubzones: z.array(line(80)).min(1).max(8),
    episodePercentage: percent, optionNames: z.array(line(120)).min(1).max(6),
  })).max(5),
}).strict();

const text = (max: number) => z.string().trim().min(1).max(max);
const ResponseSchema = z.object({
  patternReading: z.object({ classification: z.string(), confidence: z.string(), summary: text(1200) }),
  clinicalEvidenceBullets: z.array(text(600)).max(8),
  dailyCareCards: z.object({
    primaryTriggerTitle: z.string(), whatHappens: z.string().max(1200), preEmptiveSteps: z.array(text(600)).max(6),
    primaryAreaTitle: z.string(), dailyRoutine: z.array(text(600)).max(6), beforeItStrikes: z.array(text(600)).max(6),
  }),
  playbookPages: z.array(z.object({
    pageTitle: text(120), loggedSubzones: z.array(z.string()).max(12), episodePercentage: z.number(), zoneOverview: text(1200),
    options: z.array(z.object({ stepNumber: z.number(), name: text(160), tailoredExplanation: text(1200), askYourDoctor: text(600) })).max(8),
  })).max(6),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const user = await getRequestUser(req);
    if (!user) return json({ error: 'Unauthorized' }, 401);
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'AI care guide not configured' }, 503);

    const validated = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!validated.success) return json({ error: 'Invalid care guide summary', fields: validated.error.flatten().fieldErrors }, 400);

    const ai = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${CARE_GUIDE_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildCareGuideRequest(validated.data)),
      signal: AbortSignal.timeout(28000),
    });
    if (!ai.ok) {
      // Never log Google response bodies: they can contain private clinical input.
      console.error('Google care guide failed', ai.status);
      return json({ error: ai.status === 429 ? 'rate_limited' : 'ai_failed' }, 502);
    }
    let parsed: unknown;
    try { parsed = JSON.parse(readGeminiText(await ai.json())); } catch { return json({ error: 'ai_parse_failed' }, 502); }
    const result = ResponseSchema.safeParse(parsed);
    if (!result.success) return json({ error: 'ai_incomplete' }, 502);
    return json({ ...result.data, model: CARE_GUIDE_MODEL });
  } catch {
    console.error('generate-care-guide unexpected failure');
    return json({ error: 'internal_error' }, 500);
  }
});
