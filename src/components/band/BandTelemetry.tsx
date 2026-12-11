import { useEffect, useRef } from 'react';
import { Activity, Heart, Info, Pause, Play, Radio, RefreshCw, ShieldAlert, Sliders, Terminal, Zap } from 'lucide-react';
import {
  PHASE_TARGETS,
  TONIC_BASELINE_US,
  type BiometricReading,
  type IontoDeviceType,
  type IontoSessionState,
  type SimulationPhase,
  type TelemetryLogEntry,
} from '@/features/band/bandSimulation';

interface BandTelemetryProps {
  reading: BiometricReading;
  phase: SimulationPhase;
  onSetPhase: (phase: SimulationPhase) => void;
  edaThreshold: number;
  onSetEdaThreshold: (value: number) => void;
  hrThreshold: number;
  onSetHrThreshold: (value: number) => void;
  logs: TelemetryLogEntry[];
  session: IontoSessionState;
  onUpdateSession: (updater: (prev: IontoSessionState) => IontoSessionState) => void;
  onToggleSession: () => void;
}

const panel = 'rounded-2xl border border-band-edge bg-band-panel/80 p-5';
const eyebrow = 'flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-band-teal';

const PHASES: { id: SimulationPhase; tag: string; title: string; note: string; tone: 'teal' | 'amber' | 'rose' }[] = [
  { id: 'resting', tag: 'Phase 1', title: 'Resting Baseline', note: 'Calm baseline. No alerts.', tone: 'teal' },
  { id: 'pre_surge', tag: 'Phase 2 · Surge', title: 'Pre-Sweat Surge', note: 'Early warning: the band vibrates and HidroAlly alerts you.', tone: 'amber' },
  { id: 'active_sweating', tag: 'Phase 3 · Active', title: 'Active Sweating', note: 'Visible sweating episode on the skin.', tone: 'rose' },
];
const TONE = {
  teal: { text: 'text-band-teal', on: 'border-band-teal bg-band-teal/10 ring-1 ring-band-teal', dot: 'bg-band-teal' },
  amber: { text: 'text-band-amber', on: 'border-band-amber bg-band-amber/10 ring-2 ring-band-amber', dot: 'bg-band-amber' },
  rose: { text: 'text-band-rose', on: 'border-band-rose bg-band-rose/10 ring-1 ring-band-rose', dot: 'bg-band-rose' },
};

const DEVICES: { id: IontoDeviceType; area: string; note: string }[] = [
  { id: 'HydroGlove', area: 'Hands', note: 'Wet pads for palms and fingertips' },
  { id: 'HydroVisage', area: 'Face', note: 'Mask for the forehead and around the mouth' },
  { id: 'HydroSock', area: 'Feet', note: 'Sock for soles and toes' },
];

export default function BandTelemetry({
  reading, phase, onSetPhase, edaThreshold, onSetEdaThreshold, hrThreshold, onSetHrThreshold, logs, session, onUpdateSession, onToggleSession,
}: BandTelemetryProps) {
  const pulseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const edaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveRef = useRef({ reading, edaThreshold });
  liveRef.current = { reading, edaThreshold };

  // Draws both moving traces; reads the newest values through a ref so the loop never restarts.
  useEffect(() => {
    const pulse: number[] = new Array(120).fill(0);
    const eda: number[] = new Array(120).fill(liveRef.current.reading.edaConductance);
    let frame = 0;
    let tick = 0;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      tick++;
      const { reading: now, edaThreshold: threshold } = liveRef.current;

      const pulseCanvas = pulseCanvasRef.current;
      const pctx = pulseCanvas?.getContext('2d');
      if (pulseCanvas && pctx) {
        const w = pulseCanvas.width;
        const h = pulseCanvas.height;
        const period = Math.max(15, Math.round(3600 / now.heartRate));
        const at = tick % period;
        let value = (Math.random() - 0.5) * 0.05;
        if (at === Math.floor(period * 0.15)) value = 0.2;
        else if (at === Math.floor(period * 0.22)) value = -0.3;
        else if (at === Math.floor(period * 0.25)) value = 1.0;
        else if (at === Math.floor(period * 0.28)) value = -0.45;
        else if (at === Math.floor(period * 0.42)) value = 0.28;
        pulse.push(value);
        pulse.shift();

        pctx.fillStyle = '#060a12';
        pctx.fillRect(0, 0, w, h);
        pctx.strokeStyle = 'rgba(14, 165, 233, 0.08)';
        pctx.lineWidth = 1;
        for (let x = 0; x < w; x += 20) { pctx.beginPath(); pctx.moveTo(x, 0); pctx.lineTo(x, h); pctx.stroke(); }
        for (let y = 0; y < h; y += 20) { pctx.beginPath(); pctx.moveTo(0, y); pctx.lineTo(w, y); pctx.stroke(); }

        const critical = now.surgeLevel === 'critical';
        pctx.strokeStyle = critical ? '#EF4444' : '#0EA5E9';
        pctx.shadowColor = critical ? 'rgba(239, 68, 68, 0.5)' : 'rgba(14, 165, 233, 0.5)';
        pctx.lineWidth = 2;
        pctx.shadowBlur = 6;
        pctx.beginPath();
        pulse.forEach((v, i) => {
          const px = (i * w) / 119;
          const py = h / 2 - v * (h * 0.4);
          if (i === 0) pctx.moveTo(px, py); else pctx.lineTo(px, py);
        });
        pctx.stroke();
        pctx.shadowBlur = 0;
      }

      const edaCanvas = edaCanvasRef.current;
      const ectx = edaCanvas?.getContext('2d');
      if (edaCanvas && ectx && tick % 2 === 0) {
        const w = edaCanvas.width;
        const h = edaCanvas.height;
        eda.push(now.edaConductance + (Math.random() - 0.5) * 0.04);
        eda.shift();

        ectx.fillStyle = '#060a12';
        ectx.fillRect(0, 0, w, h);
        ectx.strokeStyle = 'rgba(20, 184, 166, 0.08)';
        ectx.lineWidth = 1;
        for (let y = 0; y < h; y += 20) { ectx.beginPath(); ectx.moveTo(0, y); ectx.lineTo(w, y); ectx.stroke(); }

        const toY = (v: number) => h - (v / 18) * (h * 0.85);
        const thresholdY = toY(threshold);
        ectx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ectx.setLineDash([4, 4]);
        ectx.beginPath(); ectx.moveTo(0, thresholdY); ectx.lineTo(w, thresholdY); ectx.stroke();
        ectx.setLineDash([]);
        ectx.font = '11px monospace';
        ectx.fillStyle = '#F59E0B';
        ectx.fillText(`ALERT LEVEL: ${threshold.toFixed(1)} μS`, 8, thresholdY - 4);

        ectx.strokeStyle = now.edaConductance >= threshold ? '#F59E0B' : '#14B8A6';
        ectx.lineWidth = 2.5;
        ectx.shadowColor = 'rgba(20, 184, 166, 0.6)';
        ectx.shadowBlur = 8;
        ectx.beginPath();
        eda.forEach((v, i) => {
          const px = (i * w) / 119;
          if (i === 0) ectx.moveTo(px, toY(v)); else ectx.lineTo(px, toY(v));
        });
        ectx.stroke();
        ectx.shadowBlur = 0;
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);

  const totalSeconds = session.sessionLengthMinutes * 60;
  const progress = Math.min(100, Math.round((session.elapsedSeconds / totalSeconds) * 100));
  const elapsed = `${Math.floor(session.elapsedSeconds / 60)}:${(session.elapsedSeconds % 60).toString().padStart(2, '0')}`;
  const delta = reading.edaConductance - TONIC_BASELINE_US;
  const critical = reading.surgeLevel === 'critical';
  const elevated = reading.surgeLevel === 'elevated';

  return (
    <div className="space-y-6 text-band-soft">
      {/* Three-phase episode simulator */}
      <section className={`${panel} shadow-xl`} aria-label="Episode simulator">
        <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className={eyebrow}><Radio className="h-3.5 w-3.5 motion-safe:animate-pulse" /><span>3-phase sweating episode simulator</span></div>
            <h2 className="mt-1 text-base font-bold text-band-ink">Choose a body state and watch the warning cascade</h2>
          </div>
          <button type="button" onClick={() => onSetPhase('pre_surge')} className="flex min-h-14 items-center gap-2 rounded-xl border border-band-amber/40 bg-band-amber/20 px-4 font-mono text-sm font-medium text-band-amber transition-colors hover:bg-band-amber/30">
            <Zap className="h-4 w-4" />
            <span>Simulate quick surge spike</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PHASES.map((item) => {
            const tone = TONE[item.tone];
            const active = phase === item.id;
            const target = PHASE_TARGETS[item.id];
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSetPhase(item.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${active ? tone.on : 'border-band-edge bg-band-deep/60 hover:border-band-edge-strong'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-mono text-xs font-bold uppercase tracking-wider ${tone.text}`}>{item.tag}</span>
                  {active && <span className={`h-2 w-2 rounded-full ${tone.dot}`} />}
                </div>
                <div className={`mt-1 text-sm font-bold ${item.tone === 'amber' ? 'text-band-amber' : 'text-band-ink'}`}>{item.title}</div>
                <div className="mt-1 font-mono text-xs text-band-soft">{target.heartRate} BPM · {target.eda.toFixed(1)} μS</div>
                <div className="mt-1 text-xs text-band-mute">{item.note}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live readings */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Live readings">
        <div className={`${panel} !p-4`}>
          <div className="flex items-center justify-between font-mono text-xs text-band-mute"><span>HEART RATE</span><Heart className={`h-4 w-4 text-band-rose ${critical ? 'motion-safe:animate-pulse' : ''}`} /></div>
          <div className="mt-2 flex items-baseline gap-2">
            <span data-testid="band-hr" className="font-mono text-4xl font-bold tabular-nums text-band-ink">{reading.heartRate}</span>
            <span className="font-mono text-xs text-band-mute">BPM</span>
          </div>
          <div className="mt-1 font-mono text-xs text-band-mute">Heart rate variability: <span className="font-semibold text-band-teal">{reading.hrvRmssd} ms</span></div>
        </div>

        <div className={`${panel} !p-4`}>
          <div className="flex items-center justify-between font-mono text-xs text-band-mute"><span>SKIN CONDUCTANCE (EDA)</span><Zap className="h-4 w-4 text-band-teal" /></div>
          <div className="mt-2 flex items-baseline gap-2">
            <span data-testid="band-eda" className="font-mono text-4xl font-bold tabular-nums text-band-ink">{reading.edaConductance.toFixed(1)}</span>
            <span className="font-mono text-xs text-band-mute">μS</span>
          </div>
          <div className="mt-1 font-mono text-xs text-band-mute">
            Baseline: <span className="text-band-soft">{TONIC_BASELINE_US.toFixed(1)} μS</span> ·{' '}
            <span className={reading.edaConductance > edaThreshold ? 'font-bold text-band-amber' : 'text-band-teal'}>Δ {delta >= 0 ? '+' : '−'}{Math.abs(delta).toFixed(1)} μS</span>
          </div>
        </div>

        <div className={`${panel} !p-4`}>
          <div className="flex items-center justify-between font-mono text-xs text-band-mute"><span>SKIN TEMP</span><Activity className="h-4 w-4 text-band-cyan" /></div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-bold tabular-nums text-band-ink">{reading.skinTemperature.toFixed(1)}</span>
            <span className="font-mono text-xs text-band-mute">°C</span>
          </div>
          <div className="mt-1 font-mono text-xs text-band-mute">Measured at the wrist</div>
        </div>

        <div data-testid="band-status" className={`rounded-2xl border p-4 ${critical ? 'border-band-rose/60 bg-band-rose/10 text-band-rose' : elevated ? 'border-band-amber/50 bg-band-amber/10 text-band-amber' : 'border-band-teal/40 bg-band-teal/10 text-band-teal'}`}>
          <div className="flex items-center justify-between font-mono text-xs"><span>SURGE CLASSIFICATION</span><ShieldAlert className="h-4 w-4" /></div>
          <div className="mt-2 text-xl font-bold tracking-tight">{critical ? 'SPIKE WARNING' : elevated ? 'ELEVATED SURGE' : 'BASELINE NOMINAL'}</div>
          <div className="mt-1 font-mono text-xs">{critical ? 'Treatment prompt sent to HidroAlly' : elevated ? 'Rising, below the alert level' : 'Body signals stable'}</div>
        </div>
      </section>

      {/* Treatment session controller */}
      <section className="space-y-5 rounded-2xl border border-band-teal/30 bg-gradient-to-br from-band-panel via-band-panel to-band-teal/10 p-5 shadow-2xl" aria-label="Treatment session controller">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className={eyebrow}><Zap className="h-3.5 w-3.5 fill-current" /><span>Targeted iontophoresis devices</span></div>
            <h2 className="mt-1 text-lg font-bold text-band-ink">Portable Tap-Water Iontophoresis Session Controller</h2>
          </div>
          <span className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${session.isActive ? 'bg-band-teal text-band-deep' : 'bg-band-edge text-band-mute'}`}>
            {session.isActive ? `Session · ${session.currentDeliveredMa.toFixed(1)} mA` : 'Idle'}
          </span>
        </div>

        <div>
          <div className="mb-2 font-mono text-xs text-band-mute">Connected treatment device:</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {DEVICES.map((device) => (
              <button
                key={device.id}
                type="button"
                aria-pressed={session.device === device.id}
                onClick={() => onUpdateSession((prev) => ({ ...prev, device: device.id }))}
                className={`min-h-14 rounded-xl border p-3 text-left transition-colors ${session.device === device.id ? 'border-band-teal bg-band-teal/15 text-band-ink' : 'border-band-edge bg-band-deep/60 text-band-mute hover:border-band-edge-strong'}`}
              >
                <div className="flex items-center justify-between text-sm font-bold"><span>{device.id}</span><span className="font-mono text-xs text-band-teal">{device.area}</span></div>
                <div className="mt-1 text-xs text-band-mute">{device.note}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-band-edge bg-band-void p-4 font-mono">
          <div className="flex items-center justify-between text-xs text-band-mute">
            <span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${session.isActive ? 'bg-band-teal motion-safe:animate-pulse' : 'bg-band-edge-strong'}`} />{session.isActive ? 'Treating' : 'Ready'}</span>
            <span>{session.device}</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span data-testid="band-current" className="text-4xl font-bold tracking-tight text-band-ink">{session.isActive ? session.currentDeliveredMa.toFixed(1) : '0.0'}</span>
            <span className="text-sm text-band-teal">mA</span>
          </div>
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-band-edge"><div className="h-full bg-gradient-to-r from-band-teal-strong to-band-cyan transition-all duration-300" style={{ width: `${progress}%` }} /></div>
            <div className="flex justify-between text-xs text-band-mute"><span>{elapsed}</span><span>{session.sessionLengthMinutes}:00</span></div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-3">
          <div>
            <label htmlFor="band-current-slider" className="flex justify-between font-mono"><span>Target current</span><span className="font-bold text-band-teal">{session.targetCurrentMa} mA</span></label>
            <input id="band-current-slider" type="range" min={8} max={20} step={1} value={session.targetCurrentMa} className="band-range"
              onChange={(e) => { const value = parseInt(e.target.value, 10); onUpdateSession((prev) => ({ ...prev, targetCurrentMa: value, currentDeliveredMa: prev.isActive ? value : prev.currentDeliveredMa })); }} />
            <div className="flex justify-between font-mono text-xs text-band-mute"><span>8 mA (mild)</span><span>20 mA (clinical)</span></div>
          </div>

          <div>
            <div className="font-mono">Session length</div>
            <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="Session length">
              {[10, 15, 20, 25].map((minutes) => (
                <button key={minutes} type="button" aria-pressed={session.sessionLengthMinutes === minutes}
                  onClick={() => onUpdateSession((prev) => ({ ...prev, sessionLengthMinutes: minutes }))}
                  className={`min-h-14 rounded-lg font-mono transition-colors ${session.sessionLengthMinutes === minutes ? 'border border-band-teal/40 bg-band-edge font-bold text-band-teal' : 'bg-band-deep/80 text-band-mute hover:text-band-ink'}`}>
                  {minutes}m
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="band-wetness-slider" className="flex justify-between font-mono"><span>Pad wetness</span><span className="font-bold text-band-teal">{session.padWetnessPct}%</span></label>
            <input id="band-wetness-slider" type="range" min={20} max={100} step={5} value={session.padWetnessPct} className="band-range"
              onChange={(e) => { const value = parseInt(e.target.value, 10); onUpdateSession((prev) => ({ ...prev, padWetnessPct: value })); }} />
            <div className="font-mono text-xs text-band-mute">{session.padWetnessPct < 40 ? 'Under 40%: the controller pauses to protect the skin.' : 'Good skin contact.'}</div>
          </div>
        </div>

        <div className="flex items-stretch gap-3">
          <button type="button" onClick={onToggleSession}
            className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-band-deep shadow-lg transition-opacity hover:opacity-90 ${session.isActive ? 'bg-band-amber' : 'bg-band-teal-strong'}`}>
            {session.isActive
              ? <><Pause className="h-4 w-4 fill-current" /><span>Pause {session.device} session</span></>
              : <><Play className="h-4 w-4 fill-current" /><span>Start {session.device} session ({session.targetCurrentMa} mA)</span></>}
          </button>
          <button type="button" aria-label="Reset session progress"
            onClick={() => onUpdateSession((prev) => ({ ...prev, isActive: false, elapsedSeconds: 0, currentDeliveredMa: 0 }))}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-band-edge text-band-soft transition-colors hover:bg-band-edge-strong">
            <RefreshCw className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 rounded-xl border border-band-edge bg-band-deep/60 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-band-teal"><Info className="h-4 w-4 shrink-0" /><span>Why Iontophoresis Replaced Peltier Cooling</span></div>
          <p className="leading-relaxed text-band-mute">
            <strong className="text-band-ink">The Peltier cooling limitation:</strong> thermoelectric cooling only cools the skin while it is running, uses a lot of battery power, causes condensation, and does not change how the sweat glands behave — once removed, sweating resumes immediately.
          </p>
          <p className="leading-relaxed text-band-mute">
            <strong className="text-band-teal">The iontophoresis solution:</strong> by pairing the Giftovate Band's 3-minute pre-sweat warning with portable wet-pad devices (HydroGlove for hands, HydroVisage for face, HydroSock for feet), a mild 8–20 mA current delivers minerals into sweat ducts, creating an ionic plug that safely blocks hyperhidrosis for days.
          </p>
        </div>
      </section>

      {/* Moving traces */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-label="Live traces">
        <div className={`${panel} !p-4`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs text-band-soft"><span className="h-2 w-2 rounded-full bg-band-cyan motion-safe:animate-pulse" /><span>PULSE WAVE</span></div>
            <span className="font-mono text-xs text-band-mute">Heartbeat</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-band-edge bg-band-void"><canvas ref={pulseCanvasRef} width={480} height={130} className="h-[130px] w-full" aria-label="Moving pulse trace" role="img" /></div>
        </div>
        <div className={`${panel} !p-4`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs text-band-soft"><span className="h-2 w-2 rounded-full bg-band-teal motion-safe:animate-pulse" /><span>SKIN CONDUCTANCE (μS)</span></div>
            <span className="font-mono text-xs text-band-amber">Alert: {edaThreshold.toFixed(1)} μS</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-band-edge bg-band-void"><canvas ref={edaCanvasRef} width={480} height={130} className="h-[130px] w-full" aria-label="Moving skin conductance trace" role="img" /></div>
        </div>
      </section>

      {/* Alert sensitivity */}
      <section className={`${panel} space-y-4`} aria-label="Alert thresholds">
        <div className={eyebrow}><Sliders className="h-3.5 w-3.5" /><span>Configurable alert thresholds</span></div>
        <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
          <div>
            <label htmlFor="band-eda-threshold" className="flex justify-between gap-2 font-mono"><span>Skin conductance alert level</span><span className="font-bold text-band-teal">{edaThreshold.toFixed(1)} μS</span></label>
            <input id="band-eda-threshold" type="range" min={3} max={12} step={0.5} value={edaThreshold} onChange={(e) => onSetEdaThreshold(parseFloat(e.target.value))} className="band-range" />
            <div className="flex justify-between font-mono text-xs text-band-mute"><span>3.0 (very sensitive)</span><span>12.0 (heavy sweat only)</span></div>
          </div>
          <div>
            <label htmlFor="band-hr-threshold" className="flex justify-between gap-2 font-mono"><span>Heart rate alert level</span><span className="font-bold text-band-rose">{hrThreshold} BPM</span></label>
            <input id="band-hr-threshold" type="range" min={80} max={130} step={5} value={hrThreshold} onChange={(e) => onSetHrThreshold(parseInt(e.target.value, 10))} className="band-range band-range-rose" />
            <div className="flex justify-between font-mono text-xs text-band-mute"><span>80 BPM</span><span>130 BPM</span></div>
          </div>
        </div>
      </section>

      {/* Event stream */}
      <section className={panel} aria-label="Event stream">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs text-band-soft"><Terminal className="h-3.5 w-3.5 text-band-teal" /><span>LIVE TELEMETRY EVENT STREAM</span></div>
        <div className="h-40 space-y-2 overflow-y-auto rounded-xl border border-band-edge bg-band-deep/70 p-3 font-mono text-xs" tabIndex={0} role="log" aria-label="Telemetry events">
          {logs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-start gap-x-2 gap-y-0.5">
              <span className="shrink-0 text-band-mute">[{log.timestamp}]</span>
              <span className={`shrink-0 rounded px-1.5 text-[11px] font-bold uppercase ${log.type === 'alert' ? 'bg-band-rose/20 text-band-rose' : log.type === 'warning' ? 'bg-band-amber/20 text-band-amber' : 'bg-band-teal/20 text-band-teal'}`}>{log.type}</span>
              <span className="min-w-0 basis-full text-band-soft sm:basis-auto sm:flex-1">{log.message}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
