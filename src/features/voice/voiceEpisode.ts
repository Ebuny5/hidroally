import { z } from 'zod';
import { PRIMARY_ZONES, TRUNCAL_ZONES, TRIGGER_GROUPS } from './episodeChoices';
import type { Trigger } from '@/types';

const list = z.union([z.string().max(4000), z.array(z.string().max(200)).max(40)])
  .transform(v => (Array.isArray(v) ? v : v.split(',')).map(s => s.trim()).filter(Boolean));
const toolSchema = z.object({
  body_areas: list,
  triggers: list,
  severity: z.coerce.number().int().min(1).max(4),
  notes: z.string().max(8000).optional().default(''),
});
const key = (s: string) => s.toLowerCase().replace(/[_/&]+/g, ' ').replace(/\s+/g, ' ').trim();
const areas = [...PRIMARY_ZONES, ...TRUNCAL_ZONES,
  { id: 'fingers', label: 'Fingers' }, { id: 'toes', label: 'Toes' },
  { id: 'feet_soles', label: 'Feet & Soles' }, { id: 'face_scalp', label: 'Face & Scalp' }];
const aliases: Record<string, string> = {
  high_humidity: 'humidity', transitional_temperature: 'transitional_temp',
  outdoor_sun_exposure: 'sun_exposure', physical_exercise: 'physical_exertion',
  blood_pressure_medication: 'bp_meds', insulin_diabetes_medication: 'diabetes_meds',
  hormonal_changes: 'hormonal', illness_fever: 'fever', supplements_herbal: 'supplements',
  anticipatory_sweating: 'anticipatory',
};
export function parseVoiceEpisode(input: unknown) {
  const p = toolSchema.parse(input);
  const bodyAreas = [...new Set(p.body_areas.map(v => areas.find(a => key(a.id) === key(v) || key(a.label) === key(v))?.id ?? v))];
  if (!bodyAreas.length) throw new Error('Please tell HidroAlly at least one affected area before saving.');
  const options = TRIGGER_GROUPS.flatMap(g => g.items);
  const triggers = p.triggers.map(v => {
    const normalized = aliases[v.toLowerCase().replace(/\s+/g, '_')] ?? v;
    const option = options.find(o => key(o.id) === key(normalized) || key(o.label) === key(normalized));
    return { id: option?.id ?? v, name: option?.label ?? v, label: option?.label ?? v,
      value: option?.id ?? v, type: option?.type ?? 'custom', category: option?.type ?? 'custom', icon: option?.icon ?? 'zap' } as unknown as Trigger;
  }).filter((t, i, all) => all.findIndex(x => key(x.value) === key(t.value)) === i);
  return { bodyAreas, triggers, severity: p.severity, notes: p.notes.trim() };
}
export function voiceGreeting(name: string) {
  const first = name.trim().split(/\s+/)[0];
  return `Hi${first ? ` ${first}` : ' there'}, I'm right here with you. Whenever you're ready, tell me about this episode and how you're feeling.`;
}

/** A session may retry a rejected save, but never repeat an in-flight or successful save. */
export function createVoiceSaveGuard() {
  let claimed = false;
  return {
    claim() { if (claimed) return false; claimed = true; return true; },
    release() { claimed = false; },
  };
}
