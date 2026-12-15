import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://esm.sh/zod@3.23.8';
import { getRequestUser } from '../_shared/requireUser.ts';
const AGENT_ID = 'agent_4101m9v97axwf6g9cj81hb9wkatx';
Deno.serve(async req => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!await getRequestUser(req)) return json({ error: 'Please sign in before starting voice logging.' }, 401);
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const input = z.object({}).strict().safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: 'Invalid conversation request', fields: input.error.flatten() }, 400);
  const key = Deno.env.get('ELEVENLABS_API_KEY');
  if (!key) return json({ error: 'Voice logging is not configured yet. Please use the form.' }, 503);
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${AGENT_ID}`, {
      headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const details = await res.text();
      console.error(`ElevenLabs conversation request failed [${res.status}]: ${details}`);
      const missingAccess = details.includes('convai_write');
      return json({ error: missingAccess
        ? 'Voice logging needs ElevenLabs Agents write permission enabled on the existing API key. Please use the form for now.'
        : 'ElevenLabs could not start the conversation. Please try again or use the form.', status: res.status, details }, res.status);
    }
    const data = await res.json();
    if (typeof data.token !== 'string' || !data.token) return json({ error: 'ElevenLabs did not return a conversation token.' }, 502);
    return json({ token: data.token });
  } catch { return json({ error: 'Voice connection timed out. Please try again or use the form.' }, 502); }
});
