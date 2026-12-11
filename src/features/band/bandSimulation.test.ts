import { it, expect } from 'bun:test';
import { classifySurge, nextReading, phaseFromMode, PHASE_TARGETS, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD } from './bandSimulation';

const mid = () => 0.5;

it('resting baseline reads 72 BPM and 2.1 μS with no warning', () => {
  const r = nextReading('resting', false, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD, mid);
  expect([r.heartRate, r.edaConductance, r.surgeLevel].join(' ')).toBe('72 2.1 normal');
});

it('pre-sweat surge reads 94 BPM and 8.4 μS and raises the warning', () => {
  const r = nextReading('pre_surge', false, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD, mid);
  expect([r.heartRate, r.edaConductance, r.surgeLevel].join(' ')).toBe('94 8.4 critical');
});

it('active sweating reads 108 BPM and 14.2 μS', () => {
  const r = nextReading('active_sweating', false, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD, mid);
  expect([r.heartRate, r.edaConductance].join(' ')).toBe('108 14.2');
});

it('a running treatment session lowers the simulated skin conductance', () => {
  const r = nextReading('pre_surge', true, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD, mid);
  expect(r.edaConductance).toBe(PHASE_TARGETS.pre_surge.edaDuringSession);
});

it('heart rate alone can raise the warning', () => {
  expect(classifySurge(2.1, 95, 6, 95)).toBe('critical');
});

it('conductance above 4.5 μS but under the alert threshold is elevated', () => {
  expect(classifySurge(5, 72, 6, 95)).toBe('elevated');
});

it('older Resting, Active and Trigger links open the matching phase', () => {
  expect([phaseFromMode('Resting'), phaseFromMode('Active'), phaseFromMode('Trigger'), phaseFromMode(null)].join(' '))
    .toBe('resting pre_surge active_sweating resting');
});
