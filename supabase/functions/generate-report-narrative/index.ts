// Wording for the doctor's report: Section 1 narrative, Section 5 self-care and
// Section 6 questions. Every figure is calculated in the app and passed in as
// facts; this function never reads or computes patient numbers itself.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { getRequestUser } from '../_shared/requireUser.ts';
import { readGeminiText } from '../_shared/geminiText.ts';
import { buildNarrativeRequest, NARRATIVE_MODEL } from './narrative.ts';

const line = (max: number) => z.string().trim().min(1).max(max);
const RequestSchema = z.object({
  facts: z.array(line(400)).min(3).max(80),
  discuss: z.array(line(600)).max(8).default([]),
});
const ResponseSchema = z.object({
  narrative: z.string().trim().min(40).max(1600),
  selfCare: z.array(z.string().trim().min(10).max(500)).min(2).max(8),
  doctorQuestions: z.array(z.string().trim().min(10).max(400)).min(2).max(8),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const clean = (v: string) => v.replace(/[\u0000-\u001f]/g, ' ').trim();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const user = await getRequestUser(req);
    if (!user) return json({ error: 'Unauthorized' }, 401);
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return json({ error: 'AI narrative not configured' }, 503);

    const validated = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!validated.success) return json({ error: 'Invalid report facts', fields: validated.error.flatten().fieldErrors }, 400);
    const { facts, discuss } = validated.data;

    const ai = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${NARRATIVE_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildNarrativeRequest(facts.map(clean), discuss.map(clean))),
      signal: AbortSignal.timeout(20000),
    });
    if (!ai.ok) {
      // Never log Google response bodies: they can contain private clinical input.
      console.error('Google report narrative failed', ai.status);
      return json({ error: ai.status === 429 ? 'rate_limited' : 'ai_failed' }, 502);
    }
    let parsed: unknown;
    try { parsed = JSON.parse(readGeminiText(await ai.json())); } catch { return json({ error: 'ai_parse_failed' }, 502); }
    const result = ResponseSchema.safeParse(parsed);
    if (!result.success) return json({ error: 'ai_incomplete' }, 502);
    return json({ ...result.data, model: NARRATIVE_MODEL });
  } catch {
    console.error('generate-report-narrative unexpected failure');
    return json({ error: 'internal_error' }, 500);
  }
});
