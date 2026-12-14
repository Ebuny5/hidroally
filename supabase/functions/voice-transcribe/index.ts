// Voice transcription + high-intelligence deterministic tagging edge function
// Accepts: { audio_base64: string, mode: 'transcribe' | 'confirm' | 'extract', text?: string }
// - transcribe: full episode speech → ElevenLabs transcript
// - confirm: short yes/no clip → ElevenLabs transcript
// - extract: text → Pure Deterministic Warrior Engine (No Gemini)

import { decodeAudio, MAX_AUDIO_BYTES, transcribeSpeech } from '../_shared/elevenlabsStt.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};


function inferSeverity(text: string): number {
  const lower = text.toLowerCase();
  if (/\b(extreme|unbearable|dripping|soaked|drenched|pouring|couldn'?t function|hdss\s*5|ruined)\b/.test(lower)) return 5;
  if (/\b(severe|badly|really bad|very bad|barely tolerable|interfered|hdss\s*4|ruined)\b/.test(lower)) return 4;
  if (/\b(moderate|noticeable|bothering|annoying|hdss\s*3)\b/.test(lower)) return 3;
  if (/\b(mild|little|slight|some|hdss\s*2)\b/.test(lower)) return 2;
  if (/\b(barely|not noticeable|never noticeable|hdss\s*1)\b/.test(lower)) return 1;
  return 3;
}

function warriorEngineExtract(text: string) {
  const lower = text.toLowerCase();
  const bodyAreas: string[] = [];
  const triggers: string[] = [];

  // --- PALMS / HANDS ---
  if (/\b(palm|palms|hand|hands|pen is slippery|slippery|document|grasp|hold|shake|shake hands|date|crummy)\b/.test(lower)) {
    bodyAreas.push('palms');
  }
  if (/\b(finger|fingers|fingertips?)\b/.test(lower)) bodyAreas.push('fingers');

  // --- FEET / SOLES ---
  if (/\b(sole|soles|feet|foot|slippery on tiles|shoe|shoes|shoe ruined|smell|foul smell|gait|stand|can't walk well|walking)\b/.test(lower)) {
    bodyAreas.push('feet');
  }
  if (/\b(toe|toes)\b/.test(lower)) bodyAreas.push('toes');

  // --- FACE / SCALP ---
  if (/\b(face|forehead|cheek|cheeks|chin|upper lip|makeup|ruined makeup|rashes|soaked)\b/.test(lower)) {
    bodyAreas.push('face');
  }
  if (/\b(scalp|hair|head)\b/.test(lower) && !/\b(headache|forehead)\b/.test(lower)) bodyAreas.push('scalp');
  if (/\b(face and scalp|head and face)\b/.test(lower)) bodyAreas.push('face_scalp');

  // --- ARMPITS / TRUNK ---
  if (/\b(underarm|underarms|armpit|armpits|arm pit|arm pits|pits|cloth ruined|ruined my clothes)\b/.test(lower)) {
    bodyAreas.push('underarms');
  }
  if (/\b(chest)\b/.test(lower)) bodyAreas.push('chest');
  if (/\b(back)\b/.test(lower)) bodyAreas.push('back');
  if (/\b(torso|trunk|stomach|abdomen|ruined my trunk)\b/.test(lower)) bodyAreas.push('trunk');
  if (/\b(groin|crotch|inner thigh|inner thighs)\b/.test(lower)) bodyAreas.push('groin');

  // --- ENTIRE BODY ---
  if (/\b(whole body|entire body|all over|everywhere|full body|drenched|soaked)\b/.test(lower)) {
    bodyAreas.push('entire_body');
  }

  // --- TRIGGERS ---
  if (/\b(hot|heat|warm|temperature|no ventilation|no ac|no air conditioning)\b/.test(lower)) triggers.push('hot_temperature');
  if (/\b(humid|humidity|muggy|sticky air)\b/.test(lower)) triggers.push('high_humidity');
  if (/\b(crowd|crowded|packed|gathering|wedding|party|event|room full of people)\b/.test(lower)) triggers.push('crowded_spaces');
  if (/\b(bright|glare|lights?)\b/.test(lower)) triggers.push('bright_lights');
  if (/\b(loud|noise|noisy)\b/.test(lower)) triggers.push('loud_noises');
  if (/\b(ac|air conditioning|outside to inside|inside to outside|temperature change|transition)\b/.test(lower)) triggers.push('transitional_temperature');
  if (/\b(synthetic|polyester|nylon|fabric|clothing|thick clothing)\b/.test(lower)) triggers.push('synthetic_fabrics');
  if (/\b(sun|sunny|outdoor|outside)\b/.test(lower)) triggers.push('outdoor_sun_exposure');
  if (/\b(poor airflow|no ventilation|stagnant air|stuffy|no airflow)\b/.test(lower)) triggers.push('poor_ventilation');

  if (/\b(stress|stressed)\b/.test(lower)) triggers.push('stress');
  if (/\b(pressure|exhausted|working since morning|deadline|work)\b/.test(lower)) triggers.push('work_pressure');
  if (/\b(fear|afraid|scared|terrified|frightened)\b/.test(lower)) triggers.push('fear');
  if (/\b(anxious|anxiety|panic|worried)\b/.test(lower)) triggers.push('anxiety');
  if (/\b(embarrass|ashamed)\b/.test(lower)) triggers.push('embarrassment');
  if (/\b(excited|excitement)\b/.test(lower)) triggers.push('excitement');
  if (/\b(fight|upset|angry|anger|mad)\b/.test(lower)) triggers.push('anger');
  if (/\b(nervous|nerves)\b/.test(lower)) triggers.push('nervousness');

  if (/\b(presentation|public speak|speech|interview)\b/.test(lower)) triggers.push('public_speaking');
  if (/\b(social|people|meeting|party|date)\b/.test(lower)) triggers.push('social_interaction');
  if (/\b(exam|test|school)\b/.test(lower)) triggers.push('exam_test_situation');

  if (/\b(spicy|chilli|chili|pepper)\b/.test(lower)) triggers.push('spicy_food');
  if (/\b(coffee|caffeine)\b/.test(lower)) triggers.push('caffeine');
  if (/\b(alcohol|beer|wine)\b/.test(lower)) triggers.push('alcohol');
  if (/\b(hot drink|tea|coffee)\b/.test(lower)) triggers.push('hot_drinks');
  if (/\b(heavy meal|big meal|ate too much|heavy food|ate heavy food)\b/.test(lower)) triggers.push('heavy_meals');
  if (/\b(energy drink|red bull|monster)\b/.test(lower)) triggers.push('energy_drinks');

  if (/\b(dancing|dance|danced)\b/.test(lower)) triggers.push('dancing');
  if (/\b(exercise|gym|workout|running|sport|walking fast|ran|race)\b/.test(lower)) triggers.push('physical_exercise');
  if (/\b(night sweat|woke up sweating|sleep)\b/.test(lower)) triggers.push('night_sweats');
  if (/\b(poor sleep|bad sleep|tired)\b/.test(lower)) triggers.push('poor_sleep');
  if (/\b(hormone|period|menopause)\b/.test(lower)) triggers.push('hormonal_changes');
  if (/\b(fever|ill|sick|infection)\b/.test(lower)) triggers.push('illness_fever');
  if (/\b(low sugar|hypoglycemia|hypoglycaemia)\b/.test(lower)) triggers.push('hypoglycemia');
  if (/\b(new medication|new medicine|started medication)\b/.test(lower)) triggers.push('new_medication');

  // TRIPLE DEFAULT for vague logs
  const finalAreas = bodyAreas.length > 0 ? Array.from(new Set(bodyAreas)) : ['palms', 'face', 'feet'];

  return {
    body_areas: finalAreas,
    triggers: Array.from(new Set(triggers)),
    severity: inferSeverity(text),
    source: 'warrior_deterministic_engine_v2'
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const mode = body.mode || 'transcribe';

    if (mode === 'extract') {
      const tags = warriorEngineExtract(String(body.text || ''));
      return new Response(JSON.stringify({ tags }), {
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      });
    }

    if (!body.audio_base64) {
      return new Response(JSON.stringify({ error: 'audio_base64 required' }), {
        status: 400,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      });
    }

    if (typeof body.audio_base64 !== 'string' || body.audio_base64.length > MAX_AUDIO_BYTES * 1.4) {
      return new Response(JSON.stringify({ error: 'audio_base64 must be a recording under 15 MB' }), {
        status: 400,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      });
    }

    let audio: ReturnType<typeof decodeAudio>;
    try {
      audio = decodeAudio(body.audio_base64);
    } catch {
      return new Response(JSON.stringify({ error: 'audio_base64 is not valid base64' }), {
        status: 400,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
      });
    }
    // A clip this small holds no speech; skip the provider call.
    const transcript = audio.bytes.length < 500 ? '' : await transcribeSpeech(audio.bytes, audio.mimeType);
    return new Response(JSON.stringify({ transcript }), {
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  } catch (e) {
    console.error('voice-transcribe error', e);
    return new Response(JSON.stringify({ error: 'An internal error occurred during transcription' }), {
      status: 500,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
});
