import { describe, it, expect } from 'bun:test';
import { calculateSweatRiskV2, highRiskTip } from './sweatRiskCalculator';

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
