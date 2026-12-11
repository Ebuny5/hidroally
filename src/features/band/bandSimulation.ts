export type SimulationPhase = 'resting' | 'pre_surge' | 'active_sweating';
export type SurgeLevel = 'normal' | 'elevated' | 'critical';
export type IontoDeviceType = 'HydroGlove' | 'HydroVisage' | 'HydroSock';

export interface IontoSessionState {
  isActive: boolean;
  device: IontoDeviceType;
  targetCurrentMa: number;
  currentDeliveredMa: number;
  sessionLengthMinutes: number;
  elapsedSeconds: number;
  padWetnessPct: number;
}

export interface BiometricReading {
  timestamp: number;
  heartRate: number;
  edaConductance: number;
  skinTemperature: number;
  hrvRmssd: number;
  surgeLevel: SurgeLevel;
}

export interface TelemetryLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'warning' | 'alert' | 'link';
  message: string;
}

export const TONIC_BASELINE_US = 2.0;
export const DEFAULT_EDA_THRESHOLD = 6.0;
export const DEFAULT_HR_THRESHOLD = 95;
export const ELEVATED_EDA_US = 4.5;

interface PhaseTarget { heartRate: number; eda: number; edaDuringSession: number; skinTemperature: number; hrvRmssd: number }

/** Simulated centre values for each phase of a sweating episode. */
export const PHASE_TARGETS: Record<SimulationPhase, PhaseTarget> = {
  resting: { heartRate: 72, eda: 2.1, edaDuringSession: 2.1, skinTemperature: 33.8, hrvRmssd: 58 },
  pre_surge: { heartRate: 94, eda: 8.4, edaDuringSession: 4.8, skinTemperature: 33.1, hrvRmssd: 28 },
  active_sweating: { heartRate: 108, eda: 14.2, edaDuringSession: 6.2, skinTemperature: 35.4, hrvRmssd: 22 },
};

/** A reading is a warning when either alert threshold is reached, elevated above 4.5 μS, otherwise normal. */
export function classifySurge(eda: number, heartRate: number, edaThreshold: number, hrThreshold: number): SurgeLevel {
  if (eda >= edaThreshold || heartRate >= hrThreshold) return 'critical';
  return eda > ELEVATED_EDA_US ? 'elevated' : 'normal';
}

/** Older links open the page with ?mode=Resting|Active|Trigger. */
export function phaseFromMode(mode: string | null): SimulationPhase {
  if (mode === 'Trigger') return 'active_sweating';
  if (mode === 'Active') return 'pre_surge';
  return 'resting';
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** One simulated sample around the phase's centre values; `random` returns 0..1. */
export function nextReading(
  phase: SimulationPhase,
  sessionActive: boolean,
  edaThreshold: number,
  hrThreshold: number,
  random: () => number = Math.random,
  now: number = Date.now(),
): BiometricReading {
  const target = PHASE_TARGETS[phase];
  const baseEda = sessionActive ? target.edaDuringSession : target.eda;
  const heartRate = Math.round(target.heartRate + (random() - 0.5) * 3);
  const edaConductance = Math.max(0.5, round1(baseEda + (random() - 0.5) * 0.3));
  return {
    timestamp: now,
    heartRate,
    edaConductance,
    skinTemperature: round1(target.skinTemperature + (random() - 0.5) * 0.1),
    hrvRmssd: Math.round(target.hrvRmssd + (random() - 0.5) * 4),
    surgeLevel: classifySurge(edaConductance, heartRate, edaThreshold, hrThreshold),
  };
}
