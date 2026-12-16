import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { climateVoiceDelivery } from '../../supabase/functions/send-push-notification/deliveryRules';

describe('closed-app climate voice', () => {
  it('sends each risk level to its own channel and recording', () => {
    for (const level of ['low', 'moderate', 'high', 'extreme']) {
      expect(climateVoiceDelivery(level, true)).toEqual({ channelId: `climate_voice_${level}`, sound: `climate_${level}` });
    }
  });
  it('keeps the default sound for climate alerts without a level and for other notifications', () => {
    expect(climateVoiceDelivery('climate', true)).toEqual({ channelId: 'climate', sound: 'default' });
    expect(climateVoiceDelivery('system', false)).toEqual({ channelId: 'reminder', sound: 'default' });
  });
  it('ships the recording each channel plays, identical to the owner\'s clip', () => {
    for (const level of ['low', 'moderate', 'high', 'extreme']) {
      const packaged = `native/android/res/raw/climate_${level}.mp3`;
      expect(existsSync(packaged)).toBe(true);
      expect(readFileSync(packaged).equals(readFileSync(`public/sounds/voice-female-${level}.mp3`))).toBe(true);
    }
  });
});
