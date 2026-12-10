import { deepStrictEqual, notDeepStrictEqual } from 'node:assert';
import { describe, it, expect } from 'bun:test';
import { calculateSweatRiskV2, highRiskTip, riskBannerTip, riskBannerOptions } from './sweatRiskCalculator';

describe('humid evaporative block', () => {
  it('25°C with 95% humidity is Moderate, not Low', () => {
    expect(calculateSweatRiskV2({ temperature: 25, humidity: 95, uvIndex: 0 }).level).toBe('moderate');
  });
  it('22°C with 95% humidity stays Low', () => {
    expect(calculateSweatRiskV2({ temperature: 22, humidity: 95, uvIndex: 0 }).level).toBe('low');
  });
});

describe('climate reason matches real driver', () => {
  it('35.1°C at 34% humidity blames heat, not humidity', () => {
    const d = calculateSweatRiskV2({ temperature: 35.1, humidity: 34, uvIndex: 4 }).description;
    expect(d.includes('High temperature')).toBe(true);
    expect(d.includes('high humidity')).toBe(false);
  });
});

describe('home banner tip matches real driver', () => {
  it('33.4°C at 27% humidity does not say high humidity', () => {
    const t = highRiskTip(33.4, 27);
    expect(t.toLowerCase().includes('humid')).toBe(false);
    expect(t.includes('High heat')).toBe(true);
  });
  it('26°C at 80% humidity says high humidity', () => {
    expect(highRiskTip(26, 80).includes('High humidity')).toBe(true);
  });
});

describe('climate-eligible home banner rotation', () => {
  it('high risk in dry heat rotates two options and wraps', () => {
    const options = riskBannerOptions('high', 33.4, 27);
    expect(options.length).toBe(2);
    deepStrictEqual(riskBannerTip('high', 33.4, 27, 0), options[0]);
    deepStrictEqual(riskBannerTip('high', 33.4, 27, 1), options[1]);
    deepStrictEqual(riskBannerTip('high', 33.4, 27, 2), options[0]);
  });
  it('high risk in humid air cycles all three options', () => {
    const options = riskBannerOptions('high', 33, 80);
    expect(options.length).toBe(3);
    expect(new Set(options.map(tip => tip.text)).size).toBe(3);
    for (let step = 0; step < 6; step++) {
      deepStrictEqual(riskBannerTip('high', 33, 80, step), options[step % 3]);
    }
  });
  it('humidity-only third option is eligible at 65%, not below', () => {
    expect(riskBannerOptions('high', 33, 64.9).length).toBe(2);
    expect(riskBannerOptions('high', 33, 65).length).toBe(3);
  });
  it('moderate keeps the one climate-matching variant instead of rotating incompatible advice', () => {
    expect(riskBannerOptions('moderate', 29.2, 36).length).toBe(1);
    deepStrictEqual(riskBannerTip('moderate', 29.2, 36, 10), riskBannerTip('moderate', 29.2, 36, 0));
    notDeepStrictEqual(riskBannerTip('moderate', 29.2, 36), riskBannerTip('moderate', 29.2, 80));
  });
  it('extreme cycles both options with the heat variant matching humidity', () => {
    for (const humidity of [27, 80]) {
      const options = riskBannerOptions('extreme', 36, humidity);
      expect(options.length).toBe(2);
      deepStrictEqual(riskBannerTip('extreme', 36, humidity, 1), options[1]);
      deepStrictEqual(riskBannerTip('extreme', 36, humidity, 2), options[0]);
    }
    notDeepStrictEqual(riskBannerTip('extreme', 36, 27), riskBannerTip('extreme', 36, 80));
  });
  it('does not invent severe heat for an extreme rating without hot readings', () => {
    expect(riskBannerOptions('extreme', 25, 80).length).toBe(1);
    expect(riskBannerOptions('extreme').length).toBe(1);
  });
});
