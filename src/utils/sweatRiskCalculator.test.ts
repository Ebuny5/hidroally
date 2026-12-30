import { deepStrictEqual, notDeepStrictEqual } from 'node:assert';
import { describe, it, expect } from 'bun:test';
import { calculateSweatRiskV2, highRiskTip, riskBannerTip, riskBannerOptions, climateAlertOptions, climateAlertCopy, climateAlertStep } from './sweatRiskCalculator';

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
    const r = calculateSweatRiskV2({ temperature: 35.1, humidity: 34, uvIndex: 4 });
    expect(r.message).toBe('Intense dry heat');
    expect(r.description).toBe('Feels like 36°C, Humidity 34%, UV 4.0. Rest somewhere cool or shaded.');
    expect(/humid|sticky|humidity only/i.test(r.description.replace(/Humidity \d+%/i, ''))).toBe(false);
    expect(r.description.includes('—')).toBe(false);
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
  it('high risk in dry heat rotates three options with the new wording second', () => {
    const options = riskBannerOptions('high', 33.4, 27);
    expect(options.length).toBe(3);
    expect(options[1].text).toBe('Hot, dry day ahead, stay cool and drink plenty of water.');
    expect(options.some(tip => /humid/i.test(tip.text))).toBe(false);
    for (let step = 0; step < 6; step++) deepStrictEqual(riskBannerTip('high', 33.4, 27, step), options[step % 3]);
  });
  it('high risk in humid air cycles four distinct options', () => {
    const options = riskBannerOptions('high', 33, 80);
    expect(options.length).toBe(4);
    expect(options[1].text).toBe('Warm and humid today, stay near airflow and sip cool water.');
    expect(options.some(tip => tip.text.includes('—'))).toBe(false);
    expect(new Set(options.map(tip => tip.text)).size).toBe(4);
    for (let step = 0; step < 8; step++) deepStrictEqual(riskBannerTip('high', 33, 80, step), options[step % 4]);
  });
  it('humidity-only options are eligible at 65%, not below', () => {
    expect(riskBannerOptions('high', 33, 64.9).some(tip => /humid/i.test(tip.text))).toBe(false);
    expect(riskBannerOptions('high', 33, 65).filter(tip => /humid/i.test(tip.text)).length).toBe(3);
  });
  it('strong sun becomes the second high-risk option only at UV 7 and above', () => {
    expect(riskBannerOptions('high', 33, 30, 7)[1].text.startsWith('Strong sun right now')).toBe(true);
    expect(riskBannerOptions('high', 33, 30, 6.9)[1].text.startsWith('Strong sun')).toBe(false);
  });
  it('moderate rotates two options that both match the air', () => {
    const dry = riskBannerOptions('moderate', 29.2, 36);
    expect(dry.length).toBe(2);
    expect(dry.some(tip => /humid|sticky/i.test(tip.text))).toBe(false);
    deepStrictEqual(riskBannerTip('moderate', 29.2, 36, 2), dry[0]);
    deepStrictEqual(riskBannerTip('moderate', 29.2, 36, 1), dry[1]);
    notDeepStrictEqual(riskBannerTip('moderate', 29.2, 36), riskBannerTip('moderate', 29.2, 80));
  });
  it('extreme cycles three options with the heat variants matching humidity', () => {
    for (const humidity of [27, 80]) {
      const options = riskBannerOptions('extreme', 36, humidity);
      expect(options.length).toBe(3);
      deepStrictEqual(riskBannerTip('extreme', 36, humidity, 1), options[1]);
      deepStrictEqual(riskBannerTip('extreme', 36, humidity, 3), options[0]);
    }
    expect(riskBannerOptions('extreme', 36, 27).some(tip => /humid|sticky/i.test(tip.text))).toBe(false);
  });
  it('does not invent severe heat for an extreme rating without hot readings', () => {
    for (const options of [riskBannerOptions('extreme', 25, 80), riskBannerOptions('extreme')]) {
      expect(options.length).toBe(2);
      expect(options.some(tip => /severe heat|very hot|hot, dry/i.test(tip.text))).toBe(false);
    }
  });
  it('low risk keeps its single message', () => {
    expect(riskBannerOptions('low', 22, 40).length).toBe(1);
  });
});

describe('in-app climate alert wording', () => {
  const weather = { temperature: 35.1, humidity: 34, uvIndex: 4, realFeel: 36.2 };
  const risk = calculateSweatRiskV2(weather);
  it('alternates the established and the new wording', () => {
    const [first, second] = climateAlertOptions(risk, weather);
    expect(first.title).toBe('HidroAlly Alert: Intense dry heat');
    expect(first.body).toBe('Feels like 36°C, Humidity 34%, UV 4.0. Rest somewhere cool or shaded.');
    expect(first.title.includes('—')).toBe(false);
    deepStrictEqual(second, {
      title: 'Intense heat right now ☀️',
      body: 'Feels like 36°C, Humidity 34% (dry air). Rest somewhere cool or shaded.',
    });
    deepStrictEqual(climateAlertCopy(risk, weather, 0), first);
    deepStrictEqual(climateAlertCopy(risk, weather, 1), second);
    deepStrictEqual(climateAlertCopy(risk, weather, 2), first);
  });
  it('consecutive hours use different wording', () => {
    expect(climateAlertStep(3_600_000 * 10) % 2 === climateAlertStep(3_600_000 * 11) % 2).toBe(false);
  });
});
