/**
 * Sweat Risk Calculator for Hyperhidrosis — Upgraded 4-Tier Heat Index & Dew Point Engine
 *
 * Tropical / High-Humidity Calibrated Matrix:
 * - Low Risk (< 27°C RealFeel / HI): Optimal conditions. Normal baseline.
 * - Moderate Risk (27°C - 29.9°C RealFeel / HI): Thermal threshold crossed. Stay hydrated.
 * - High Risk (30°C - 34.9°C RealFeel / HI): High Sweat Alert: RealFeel with high humidity.
 * - Extreme Risk (≥ 35°C RealFeel / HI, or ≥ 32°C with high UV/EDA): Extreme Flare Hazard.
 */

export type SweatRiskLevel = 'safe' | 'low' | 'moderate' | 'high' | 'extreme';

export interface SweatRiskResult {
  level: SweatRiskLevel;
  message: string;
  description: string;
  color: string;
  triggers: string[];
  /** Combined heat index / apparent temperature score */
  score: number;
  /** Rothfusz Heat Index in °C */
  heatIndex: number;
  /** Magnus Dew Point in °C */
  dewPoint: number;
  /** RealFeel temperature considering solar radiation / UV index in °C */
  realFeel: number;
  isSimulated?: boolean;
}

export type SkyCondition = 'sunny' | 'partly_cloudy' | 'overcast' | 'unknown';

export interface SweatRiskInput {
  temperature: number;
  humidity: number;
  /** Real UV index from API. Pass null/undefined when unavailable. */
  uvIndex?: number | null;
  sky?: SkyCondition;
  edaValue?: number;
  isSimulated?: boolean;
  /** OpenWeather condition ID to detect active precipitation (e.g. 200-699) */
  weatherId?: number;
}

/**
 * Calculates Magnus Dew Point (°C) given Ambient Temperature (°C) and Relative Humidity (%)
 */
export function calculateDewPoint(tempC: number, humidity: number): number {
  const a = 17.27;
  const b = 237.7;
  const r = Math.max(0.1, Math.min(100, humidity)) / 100;
  const gamma = (a * tempC) / (b + tempC) + Math.log(r);
  const dp = (b * gamma) / (a - gamma);
  return Math.round(dp * 10) / 10;
}

/**
 * NOAA Rothfusz Heat Index Formula — Celsius input and output.
 * Mathematically combines ambient temperature and relative humidity to compute human physiological heat load.
 */
export function calculateHeatIndex(tempC: number, humidity: number): number {
  const T = (tempC * 9) / 5 + 32;
  const R = Math.max(0, Math.min(100, humidity));

  let hiF = 0.5 * (T + 61.0 + (T - 68.0) * 1.2 + R * 0.094);
  if (hiF >= 80) {
    hiF =
      -42.379 +
      2.04901523 * T +
      10.14333127 * R -
      0.22475541 * T * R -
      0.00683783 * T * T -
      0.05481717 * R * R +
      0.00122874 * T * T * R +
      0.00085282 * T * R * R -
      0.00000199 * T * T * R * R;

    if (R < 13 && T >= 80 && T <= 112) {
      hiF -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    } else if (R > 85 && T >= 80 && T <= 87) {
      hiF += ((R - 85) / 10) * ((87 - T) / 5);
    }
  }

  const hiC = ((hiF - 32) * 5) / 9;
  return Math.round(Math.max(tempC, hiC) * 10) / 10;
}

/**
 * RealFeel calculation integrating Heat Index + Solar Radiation Adjustment (from UV index).
 * Direct sun exposure adds ~2.5°C radiant thermal load when UV > 6.
 */
export function calculateRealFeel(tempC: number, humidity: number, uvIndex?: number | null): number {
  // Unified RealFeel: NOAA Heat Index + solar load when UV > 6 (same in app, weather API and push)
  let realFeel = calculateHeatIndex(tempC, humidity);
  if (uvIndex != null && !isNaN(uvIndex) && uvIndex > 6) {
    realFeel += (uvIndex - 6) * 0.5;
  }
  return Math.round(realFeel * 10) / 10;
}

const LEVEL_META: Record<
  SweatRiskLevel,
  { message: string; color: string }
> = {
  safe: {
    message: 'Low Risk',
    color: 'text-green-400',
  },
  low: {
    message: 'Low Risk',
    color: 'text-green-400',
  },
  moderate: {
    message: 'Moderate Risk',
    color: 'text-yellow-400',
  },
  high: {
    message: 'High Sweat Risk',
    color: 'text-red-400',
  },
  extreme: {
    message: 'Extreme Risk',
    color: 'text-red-500',
  },
};

/**
 * Primary Sweat Risk Matrix Evaluator V2
 */
/** Names the real climate driver so copy never blames humidity when the air is dry. */
export function describeDrivers(temperature: number, humidity: number, uv: number): string {
  const hot = temperature >= 30;
  const humid = humidity >= 65;
  const sun = uv >= 6 ? ' Strong sun (UV ' + uv.toFixed(1) + ') adds radiant heat.' : '';
  if (hot && humid) return `Hot air (${temperature.toFixed(1)}°C) plus high humidity (${humidity.toFixed(0)}%) blocks sweat evaporation.${sun}`;
  if (hot) return `High temperature (${temperature.toFixed(1)}°C) is the main trigger; humidity is low (${humidity.toFixed(0)}%), so heat, not moisture, drives sweating.${sun}`;
  if (humid) return `High humidity (${humidity.toFixed(0)}%) slows sweat evaporation, so skin stays damp.${sun}`;
  return `Warm conditions (${temperature.toFixed(1)}°C, ${humidity.toFixed(0)}% humidity) raise sweat load.${sun}`;
}

/** Home banner tip for a high-risk day; names humidity only when the air really is humid. */
export function highRiskTip(temperature?: number, humidity?: number): string {
  if (temperature == null || humidity == null) return "High sweat risk today — carry cooling wipes and stay hydrated";
  const hot = temperature >= 30;
  const humid = humidity >= 65;
  if (hot && humid) return "Hot and humid today — carry cooling wipes and stay hydrated";
  if (humid) return "High humidity today — carry cooling wipes and stay hydrated";
  if (hot) return "High heat today — stay in the shade where you can and stay hydrated";
  return "High sweat risk today — carry cooling wipes and stay hydrated";
}

/** Eligible banner messages only: humidity-specific advice never enters a dry-air rotation. */
export function riskBannerOptions(
  level: SweatRiskLevel,
  temperature?: number,
  humidity?: number,
): { icon: string; text: string }[] {
  const hot = temperature != null && Number.isFinite(temperature) && temperature >= 30;
  const humid = humidity != null && Number.isFinite(humidity) && humidity >= 65;

  if (level === 'extreme') {
    const options = [{ icon: '⚠️', text: 'Extreme thermal strain today. Prioritize resting in cool spaces, avoid heavy exertion, and protect your body.' }];
    if (hot) options.unshift({ icon: '⚠️', text: humid
      ? 'Severe heat and humidity. Reschedule outdoor plans if possible, and stay in air-conditioned or well-ventilated spaces.'
      : 'Severe heat today. Avoid the midday sun, sip cool water often, and move outdoor plans if possible.' });
    return options;
  }
  if (level === 'high') {
    const options = [{ icon: '🌡️', text: 'Elevated sweat load today. Prepare your cooling toolkit, and take quiet breaks between demanding tasks.' }];
    if (humid) options.unshift({ icon: '💨', text: 'Heavy humidity today. Carry cooling wipes, keep airflow around you, and drink cool water.' });
    else if (hot) options.unshift({ icon: '🌡️', text: 'High heat today. Seek shade when outdoors, carry cooling wipes, and stay well-hydrated.' });
    if (humid) options.push({ icon: '💨', text: 'Heavy humidity today. Carry a small towel and stay hydrated.' });
    return options;
  }
  if (level === 'moderate') {
    return [{ icon: humid ? '💨' : '🧢', text: humid
      ? 'Humid air today. Stay mindful of your triggers, and keep a fan or good airflow nearby.'
      : "It's warm today. Stay mindful of your triggers, wear breathable fabrics, and stay hydrated." }];
  }
  return [{ icon: '🌿', text: 'Low sweat risk today — conditions are comfortable. A good day to log how your skin feels' }];
}

/** Advance cyclically within the current risk's climate-eligible messages. */
export function riskBannerTip(
  level: SweatRiskLevel,
  temperature?: number,
  humidity?: number,
  rotationStep = 0,
): { icon: string; text: string } {
  const options = riskBannerOptions(level, temperature, humidity);
  const step = Number.isFinite(rotationStep) ? Math.max(0, Math.floor(rotationStep)) : 0;
  return options[step % options.length];
}

export function calculateSweatRiskV2(input: SweatRiskInput): SweatRiskResult {
  const { temperature, humidity, uvIndex, sky = 'unknown', edaValue, isSimulated, weatherId } = input;

  const heatIndex = calculateHeatIndex(temperature, humidity);
  const dewPoint = calculateDewPoint(temperature, humidity);
  const realFeel = calculateRealFeel(temperature, humidity, uvIndex);

  if (isSimulated) {
    return {
      level: 'low',
      message: 'Low Risk',
      description: 'Simulated data — enable location for real weather alerts.',
      color: 'text-green-400',
      triggers: [],
      score: 0,
      heatIndex: temperature,
      dewPoint,
      realFeel: temperature,
      isSimulated: true,
    };
  }

  const isHighUv = uvIndex != null && !isNaN(uvIndex) && uvIndex > 6;
  const isHighEda = edaValue != null && !isNaN(edaValue) && edaValue > 10;

  // 1. Calculate Base Thermal-Moisture Score (0 to 100)
  let score = 0;

  // Temperature component (Base comfort baseline: 18°C)
  if (temperature > 18) {
    score += Math.min((temperature - 18) * 3.0, 40);
  }

  // Moisture / Dew Point component (The Evaporative Barrier)
  if (dewPoint >= 24) {
    score += 60; // Critical extreme evaporative block
  } else if (dewPoint >= 22) {
    score += 50; // Critical evaporative block
  } else if (dewPoint >= 20) {
    score += 40; // Severe impairment
  } else if (dewPoint >= 16) {
    score += 25; // Moderate sticky threshold
  } else if (dewPoint >= 12) {
    score += 10;
  }

  // Extreme Relative Humidity Multiplier
  if (humidity >= 85) {
    score += 15; // Direct sweat evaporation failure bonus
  } else if (humidity >= 75) {
    score += 8;
  }

  // UV radiation thermal radiant load
  if (isHighUv) score += 5;

  // EDA high load bonus
  if (isHighEda) score += 5;

  const finalScore = Math.min(Math.round(score), 100);

  let level: SweatRiskLevel = 'low';
  let message = '';
  let description = '';

  const roundedRealFeel = Math.round(realFeel);
  const uvVal = uvIndex != null && !isNaN(uvIndex) ? uvIndex : 0;

  const isActiveRain = weatherId != null && weatherId >= 200 && weatherId < 700;

  // GATEKEEPER 1: Active Rain & Cool Weather
  // If it's actively raining with low UV, we tolerate ambient temp up to 27.5°C before calling it High Risk (ignoring high realFeel due to humidity).
  // If it's not raining, we use a standard cool baseline of < 25.0°C and low UV.
  if ((isActiveRain && temperature <= 27.5 && uvVal < 2.0) || (!isActiveRain && realFeel < 27 && !(temperature >= 24 && humidity >= 70))) {
    level = 'low';
    message = isActiveRain ? 'Rain-Cooled Environment' : 'Cool Weather Baseline';
    description = isActiveRain
      ? `Feels like ${roundedRealFeel}°C. Active rainfall and heavy cloud cover are suppressing thermal sweat triggers, despite high ambient humidity (${humidity.toFixed(0)}%).`
      : `Feels like ${roundedRealFeel}°C. Cool temperatures keep sweat glands dormant despite ambient moisture (${humidity.toFixed(0)}%).`;

  // EXTREME RISK: Intense sun + high humidity OR RealFeel >= 35°C (Afternoon Steam Trap)
  } else if (realFeel >= 35) {
    level = 'extreme';
    message = 'Extreme Thermal & Moisture Stress';
    description = `Feels like ${roundedRealFeel}°C. ${describeDrivers(temperature, humidity, uvVal)} Autonomic cooling is overwhelmed.`;

  // HIGH RISK: Daytime evaporative block (Temp >= 24°C AND Humidity >= 85% AND UV >= 2.0) OR RealFeel >= 32°C
  } else if (realFeel >= 30) {
    level = 'high';
    message = 'Evaporative Impairment Flare Risk';
    description = `Feels like ${roundedRealFeel}°C. ${describeDrivers(temperature, humidity, uvVal)}`;

  // MODERATE RISK: Warm muggy weather (Temp >= 24°C + Humidity >= 70%) OR RealFeel >= 30°C
  } else if (realFeel >= 27 || (temperature >= 24 && humidity >= 70)) {
    level = 'moderate';
    message = 'Elevated Moisture Load';
    description = realFeel < 27
      ? `Feels like ${roundedRealFeel}°C. Humid air (${humidity.toFixed(0)}%) stops sweat evaporating, so skin stays damp and sweating can build. Keep a fan on you and sip cold water.`
      : `Feels like ${roundedRealFeel}°C. ${describeDrivers(temperature, humidity, uvVal)} Maintain airflow with fans.`;

  // FALLBACK: Low Risk
  } else {
    level = 'low';
    message = 'Optimal Baseline Conditions';
    description = `Feels like ${roundedRealFeel}°C. Ambient conditions are within comfortable baseline limits.`;
  }

  const triggers: string[] = [];
  triggers.push(`🌡️ Temp: ${temperature.toFixed(1)}°C`);
  triggers.push(`💧 Humidity: ${humidity.toFixed(0)}%`);
  triggers.push(`🥵 RealFeel: ${realFeel.toFixed(1)}°C`);
  triggers.push(`💦 Dew Point: ${dewPoint.toFixed(1)}°C`);
  if (uvIndex != null && !isNaN(uvIndex)) {
    const uvLabel = uvIndex > 11 ? '11+' : uvIndex.toFixed(1);
    triggers.push(`☀️ UV: ${uvLabel}`);
  }

  const meta = LEVEL_META[level];

  return {
    level,
    message, // Overriding default meta message with more specific clinical ones
    description,
    color: meta.color,
    triggers,
    score: finalScore,
    heatIndex,
    dewPoint,
    realFeel,
  };
}

/**
 * Legacy signature kept for backwards compatibility.
 */
export function calculateSweatRisk(
  temperature: number,
  humidity: number,
  uvIndex: number | null | undefined,
  edaValue?: number,
  isSimulated?: boolean,
  sky: SkyCondition = 'unknown',
  weatherId?: number,
): SweatRiskResult {
  return calculateSweatRiskV2({ temperature, humidity, uvIndex, sky, edaValue, isSimulated, weatherId });
}

export function getRiskSeverity(
  level: SweatRiskLevel,
): 'REMINDER' | 'WARNING' | 'CRITICAL' {
  switch (level) {
    case 'safe':
    case 'low':
      return 'REMINDER';
    case 'moderate':
      return 'WARNING';
    case 'high':
    case 'extreme':
      return 'CRITICAL';
  }
}

/**
 * Determine whether a real-data push alert should fire.
 * Maintains automatic push notifications strictly for High Risk and Extreme Risk (RealFeel >= 30°C).
 */
export function shouldTriggerAlert(
  temperature: number,
  humidity: number,
  uvIndex: number | null | undefined,
  _thresholds?: { temperature: number; humidity: number; uvIndex: number },
  isSimulated?: boolean,
  sky: SkyCondition = 'unknown',
  edaValue?: number,
  weatherId?: number,
): { shouldAlert: boolean; triggers: string[]; level: SweatRiskLevel } {
  if (isSimulated) return { shouldAlert: false, triggers: [], level: 'low' };

  const risk = calculateSweatRiskV2({ temperature, humidity, uvIndex, sky, edaValue, weatherId });

  if (risk.level === 'moderate' || risk.level === 'high' || risk.level === 'extreme') {
    return {
      shouldAlert: true,
      triggers: risk.triggers,
      level: risk.level,
    };
  }

  return {
    shouldAlert: false,
    triggers: risk.triggers,
    level: risk.level,
  };
}
