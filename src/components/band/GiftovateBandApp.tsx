import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, ChevronLeft, Loader2, Radio } from 'lucide-react';
import { edaManager } from '@/utils/edaManager';
import { useEngagement } from '@/hooks/useEngagement';
import {
  DEFAULT_EDA_THRESHOLD,
  DEFAULT_HR_THRESHOLD,
  PHASE_TARGETS,
  nextReading,
  phaseFromMode,
  type BiometricReading,
  type IontoDeviceType,
  type IontoSessionState,
  type SimulationPhase,
  type TelemetryLogEntry,
} from '@/features/band/bandSimulation';
import BandTelemetry from './BandTelemetry';
import BandAlertBanner from './BandAlertBanner';

const BandViewer3D = lazy(() => import('./BandViewer3D'));

const PHASE_LOG: Record<SimulationPhase, { type: TelemetryLogEntry['type']; message: string }> = {
  resting: { type: 'info', message: 'Resting baseline. Body signals are calm.' },
  pre_surge: { type: 'alert', message: 'Pre-episode alert: skin conductance spiked. About 3 minutes before visible sweat — treatment prompted.' },
  active_sweating: { type: 'warning', message: 'Active sweating episode under way.' },
};

const stamp = () => new Date().toLocaleTimeString();

export default function GiftovateBandApp() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { trackAction } = useEngagement();
  const initialPhase = phaseFromMode(searchParams.get('mode'));
  const returnTo = searchParams.get('returnTo');

  const [phase, setPhase] = useState<SimulationPhase>(initialPhase);
  const [edaThreshold, setEdaThreshold] = useState(DEFAULT_EDA_THRESHOLD);
  const [hrThreshold, setHrThreshold] = useState(DEFAULT_HR_THRESHOLD);
  const [alertVisible, setAlertVisible] = useState(initialPhase !== 'resting');
  const [reading, setReading] = useState<BiometricReading>(() => nextReading(initialPhase, false, DEFAULT_EDA_THRESHOLD, DEFAULT_HR_THRESHOLD, () => 0.5));
  const [session, setSession] = useState<IontoSessionState>({
    isActive: false, device: 'HydroGlove', targetCurrentMa: 12, currentDeliveredMa: 0, sessionLengthMinutes: 20, elapsedSeconds: 0, padWetnessPct: 85,
  });
  const [logs, setLogs] = useState<TelemetryLogEntry[]>(() => [
    { id: 'log-1', timestamp: stamp(), type: 'info', message: 'Checking skin contact… contact is good.' },
    { id: 'log-0', timestamp: stamp(), type: 'link', message: 'Giftovate Band connected (simulation).' },
  ]);
  const abortTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logCount = useRef(2);

  const addLog = useCallback((type: TelemetryLogEntry['type'], message: string) => {
    logCount.current += 1;
    const id = `log-${logCount.current}`;
    setLogs((prev) => [{ id, timestamp: stamp(), type, message }, ...prev.slice(0, 40)]);
  }, []);

  useEffect(() => { trackAction('wearable_simulator_uses'); }, [trackAction]);
  useEffect(() => () => { if (abortTimer.current) clearTimeout(abortTimer.current); }, []);

  // The phase's skin conductance is what the rest of the app reads, always marked as simulated.
  useEffect(() => { edaManager.saveEDA(PHASE_TARGETS[phase].eda, 'simulator'); }, [phase]);

  useEffect(() => {
    if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) return;
    const timer = setTimeout(() => navigate(returnTo), 1500);
    return () => clearTimeout(timer);
  }, [returnTo, navigate]);

  const changePhase = useCallback((next: SimulationPhase) => {
    setPhase(next);
    setAlertVisible(next !== 'resting');
    setReading(nextReading(next, false, edaThreshold, hrThreshold, () => 0.5));
    addLog(PHASE_LOG[next].type, PHASE_LOG[next].message);
    if (next === 'pre_surge') addLog('link', 'Silent vibration sent to the band.');
  }, [addLog, edaThreshold, hrThreshold]);

  const startSession = useCallback((device: IontoDeviceType) => {
    setSession((prev) => ({ ...prev, isActive: true, device, currentDeliveredMa: prev.targetCurrentMa, elapsedSeconds: prev.elapsedSeconds > 0 ? prev.elapsedSeconds : 1 }));
    addLog('info', `Treatment started: ${device} delivering ${session.targetCurrentMa}.0 mA.`);
    if (abortTimer.current) clearTimeout(abortTimer.current);
    // In the demo, six seconds of treatment settles the surge.
    abortTimer.current = setTimeout(() => {
      changePhase('resting');
      addLog('info', `Surge settled by ${device}. Skin conductance back to baseline.`);
    }, 6000);
  }, [addLog, changePhase, session.targetCurrentMa]);

  const toggleSession = useCallback(() => {
    if (session.isActive) {
      if (abortTimer.current) clearTimeout(abortTimer.current);
      setSession((prev) => ({ ...prev, isActive: false, currentDeliveredMa: 0 }));
      addLog('info', `${session.device} session paused.`);
    } else {
      startSession(session.device);
    }
  }, [addLog, session.device, session.isActive, startSession]);

  useEffect(() => {
    if (!session.isActive) return;
    const timer = setInterval(() => {
      setSession((prev) => {
        const total = prev.sessionLengthMinutes * 60;
        if (prev.elapsedSeconds >= total) return { ...prev, isActive: false, currentDeliveredMa: 0, elapsedSeconds: total };
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1, currentDeliveredMa: prev.targetCurrentMa };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session.isActive]);

  useEffect(() => {
    const timer = setInterval(() => setReading(nextReading(phase, session.isActive, edaThreshold, hrThreshold)), 1200);
    return () => clearInterval(timer);
  }, [phase, session.isActive, edaThreshold, hrThreshold]);

  const surging = reading.surgeLevel === 'critical';

  return (
    <div className="min-h-[100dvh] bg-band-void font-sans text-band-ink">
      <header className="border-b border-band-edge/80 bg-band-deep/95 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Back to Home" onClick={() => navigate('/home')} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-band-edge bg-band-panel text-band-soft transition-colors hover:bg-band-edge hover:text-band-ink">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-band-teal/40 bg-band-deep shadow-lg">
              <Activity className="h-5 w-5 text-band-teal" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight">Giftovate Band</h1>
                <span className="rounded border border-band-teal/25 bg-band-teal/10 px-2 py-0.5 font-mono text-xs font-semibold text-band-teal">Prototype</span>
              </div>
              <div className="mt-0.5 font-mono text-xs text-band-mute">Giftovate Therapeutics Ltd · Clinical EDA &amp; HRV wearable</div>
            </div>
          </div>
          <div data-testid="band-stream" className="flex items-center gap-2 self-start rounded-xl border border-band-edge bg-band-panel px-3 py-2 font-mono text-xs sm:self-auto">
            <Radio className={`h-3.5 w-3.5 motion-safe:animate-pulse ${surging ? 'text-band-rose' : 'text-band-teal'}`} />
            <span className="text-band-soft">{surging ? 'SURGE PRE-WARNING' : 'SIMULATED STREAM'}</span>
            <span className="text-band-edge-strong">|</span>
            <span className="text-band-mute">32 Hz</span>
          </div>
        </div>
      </header>

      <main className="flex flex-col lg:flex-row">
        <section aria-label="3D view of the band" className="relative h-[46vh] max-h-[440px] min-h-[320px] w-full border-b border-band-edge/80 lg:sticky lg:top-0 lg:h-[calc(100dvh-5.25rem)] lg:max-h-none lg:w-1/2 lg:border-b-0 lg:border-r">
          <Suspense fallback={<div role="status" className="flex h-full items-center justify-center gap-3 text-sm text-band-mute"><Loader2 className="h-5 w-5 motion-safe:animate-spin" />Loading the 3D band…</div>}>
            <BandViewer3D reading={reading} />
          </Suspense>
        </section>

        <section className="w-full min-w-0 lg:w-1/2">
          <div className="border-b border-band-edge/80 px-4 py-4 sm:px-6">
            <div className="flex items-center justify-center gap-2 rounded-xl bg-band-teal-strong px-3 py-3 text-sm font-bold text-band-deep">
              <Radio className="h-4 w-4" />
              <span>Live Telemetry</span>
            </div>
          </div>
          <div className="safe-area-bottom px-4 pb-24 pt-6 sm:px-6">
            <BandTelemetry
              reading={reading}
              phase={phase}
              onSetPhase={changePhase}
              edaThreshold={edaThreshold}
              onSetEdaThreshold={setEdaThreshold}
              hrThreshold={hrThreshold}
              onSetHrThreshold={setHrThreshold}
              logs={logs}
              session={session}
              onUpdateSession={setSession}
              onToggleSession={toggleSession}
            />
            <p className="mt-6 text-sm text-band-mute">Simulation only — not a live band reading or a diagnosis. The Giftovate Band and its treatment devices are in prototype development.</p>
          </div>
        </section>
      </main>

      <BandAlertBanner isVisible={alertVisible} eda={reading.edaConductance} heartRate={reading.heartRate} onDismiss={() => setAlertVisible(false)} onStartSession={startSession} session={session} />
    </div>
  );
}
