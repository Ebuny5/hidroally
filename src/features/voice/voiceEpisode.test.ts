import { describe, it, expect } from 'bun:test';
import { parseVoiceEpisode, voiceGreeting, createVoiceSaveGuard, resolveVoiceId } from './voiceEpisode';
describe('voice episode rules', () => {
  it('maps comma-separated areas and triggers to the manual form identifiers', () => {
    const p = parseVoiceEpisode({ body_areas: 'Face, Palms, Face', triggers: 'High Humidity, physical_exercise', severity: '3', notes: 'Cannot hold my pen.' });
    expect(p.bodyAreas).toEqual(['face', 'palms']);
    expect(p.triggers.map(t => t.value)).toEqual(['humidity', 'physical_exertion']);
    expect(p.severity).toBe(3);
  });
  it('preserves custom areas, custom triggers and additional notes', () => {
    const p = parseVoiceEpisode({ body_areas: 'Left elbow', triggers: 'A particular perfume', severity: 2, notes: 'Started on the bus.' });
    expect(p.bodyAreas).toEqual(['Left elbow']);
    expect(p.triggers[0].value).toBe('A particular perfume');
    expect(p.triggers[0].type).toBe('custom');
    expect(p.notes).toBe('Started on the bus.');
  });
  it('rejects missing or out-of-range severity and empty areas instead of inventing values', () => {
    for (const severity of [undefined, 0, 5, 2.5]) {
      let rejected = false;
      try { parseVoiceEpisode({ body_areas: 'Face', triggers: '', severity }); } catch { rejected = true; }
      expect(rejected).toBe(true);
    }
    let rejected = false;
    try { parseVoiceEpisode({ body_areas: '', triggers: '', severity: 2 }); } catch { rejected = true; }
    expect(rejected).toBe(true);
  });
  it('greets by first name without Warrior and handles a missing name', () => {
    expect(voiceGreeting('Gifty Aruwajoye')).toBe("Hi Gifty, I'm right here with you. Whenever you're ready, tell me about this episode and how you're feeling.");
    expect(voiceGreeting('')).toBe("Hi there, I'm right here with you. Whenever you're ready, tell me about this episode and how you're feeling.");
  });
  it('picks regional and gender-matched ElevenLabs voices with American fallback', () => {
    expect(resolveVoiceId('Nigeria', 'Male')).toBe('niA8CAFD8DcN8l6KJjuz');
    expect(resolveVoiceId('Kenya', 'Female')).toBe('YHEouMKSiM7WzRONGZ4w');
    expect(resolveVoiceId('United Kingdom', 'Male')).toBe('d1m8Ymi40kmfxA6QQi8F');
    expect(resolveVoiceId('Ireland', 'Female')).toBe('lrivmCHEM3HUU4GFbeDS');
    expect(resolveVoiceId('United States', 'Male')).toBe('sEvGe9OwdHzYMnAxOHZM');
    expect(resolveVoiceId('Canada', 'Female')).toBe('Mac2FKpSgaGIsaNRXt8A');
    expect(resolveVoiceId('Japan', 'Male')).toBe('sEvGe9OwdHzYMnAxOHZM');
    expect(resolveVoiceId('India', 'Female')).toBe('Mac2FKpSgaGIsaNRXt8A');
    expect(resolveVoiceId('Nigeria', '', 'Male')).toBe('niA8CAFD8DcN8l6KJjuz');
    expect(resolveVoiceId('Nigeria', 'Non-binary', 'Male')).toBe('YHEouMKSiM7WzRONGZ4w');
    expect(resolveVoiceId('', '')).toBe('Mac2FKpSgaGIsaNRXt8A');
  });
});

it('prevents concurrent and repeated successful saves but permits retry after rejection', () => {
  const guard = createVoiceSaveGuard();
  expect(guard.claim()).toBe(true);
  expect(guard.claim()).toBe(false);
  guard.release();
  expect(guard.claim()).toBe(true);
  expect(guard.claim()).toBe(false);
});
