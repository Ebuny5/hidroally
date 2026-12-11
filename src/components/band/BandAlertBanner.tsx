import { useState } from 'react';
import { CheckCircle2, ShieldAlert, X, Zap } from 'lucide-react';
import type { IontoDeviceType, IontoSessionState } from '@/features/band/bandSimulation';

interface BandAlertBannerProps {
  isVisible: boolean;
  eda: number;
  heartRate: number;
  onDismiss: () => void;
  onStartSession: (device: IontoDeviceType) => void;
  session: IontoSessionState;
}

const DEVICES: { id: IontoDeviceType; area: string }[] = [
  { id: 'HydroGlove', area: 'Hands' },
  { id: 'HydroVisage', area: 'Face' },
  { id: 'HydroSock', area: 'Feet' },
];

export default function BandAlertBanner({ isVisible, eda, heartRate, onDismiss, onStartSession, session }: BandAlertBannerProps) {
  const [selected, setSelected] = useState<IontoDeviceType>('HydroGlove');
  if (!isVisible) return null;
  const seconds = (session.elapsedSeconds % 60).toString().padStart(2, '0');

  return (
    <div role="alert" data-testid="band-alert" className="band-alert-in fixed left-4 right-4 top-4 z-50 sm:left-auto sm:right-6 sm:w-full sm:max-w-md" style={{ marginTop: 'env(safe-area-inset-top)' }}>
      <div className="relative overflow-hidden rounded-2xl border-2 border-band-amber/80 bg-band-panel p-4 text-band-ink shadow-2xl">
        <div className="absolute left-0 right-0 top-0 h-1 bg-gradient-to-r from-band-amber via-band-rose to-band-teal" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-band-teal-strong to-band-cyan font-mono text-xs font-bold text-band-deep">HA</div>
            <div>
              <div className="text-sm font-bold">HidroAlly</div>
              <div className="font-mono text-xs uppercase tracking-wider text-band-amber">Simulated band alert</div>
            </div>
          </div>
          <button type="button" onClick={onDismiss} aria-label="Dismiss alert" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-band-mute transition-colors hover:bg-band-edge hover:text-band-ink">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2">
          <div className="flex items-center gap-2 text-sm font-bold text-band-amber">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Sweat surge detected</span>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-band-soft">
            Skin conductance rose to <span className="font-mono font-bold text-band-ink">{eda.toFixed(1)} μS</span> at{' '}
            <span className="font-mono font-bold text-band-ink">{heartRate} BPM</span>. Visible sweating is expected in about{' '}
            <span className="font-semibold text-band-teal">3 minutes</span>.
          </p>
        </div>

        {!session.isActive && (
          <div className="mt-3">
            <div className="mb-2 font-mono text-xs uppercase tracking-wider text-band-mute">Choose a treatment device</div>
            <div className="grid grid-cols-3 gap-2">
              {DEVICES.map((device) => (
                <button
                  key={device.id}
                  type="button"
                  aria-pressed={selected === device.id}
                  onClick={() => setSelected(device.id)}
                  className={`min-h-14 rounded-lg border px-1 text-center transition-colors ${
                    selected === device.id ? 'border-band-teal bg-band-teal/20 font-bold text-band-teal' : 'border-band-edge bg-band-deep/60 text-band-mute hover:border-band-edge-strong'
                  }`}
                >
                  <div className="text-xs">{device.id}</div>
                  <div className="font-mono text-[11px] text-band-mute">{device.area}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 flex items-stretch gap-2">
          {session.isActive ? (
            <div className="flex min-h-14 flex-1 items-center justify-between rounded-xl border border-band-teal/50 bg-band-teal/20 px-3 text-sm font-semibold text-band-teal">
              <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{session.device} running · {session.currentDeliveredMa.toFixed(1)} mA</span>
              <span className="font-mono text-xs">{Math.floor(session.elapsedSeconds / 60)}:{seconds}</span>
            </div>
          ) : (
            <button type="button" onClick={() => onStartSession(selected)} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-band-teal-strong to-band-cyan px-3 text-sm font-bold text-band-deep shadow-md transition-opacity hover:opacity-90">
              <Zap className="h-4 w-4 fill-current" />
              <span>Start {selected} session</span>
            </button>
          )}
          <button type="button" onClick={onDismiss} className="min-h-14 rounded-xl bg-band-edge px-4 text-sm font-medium text-band-soft transition-colors hover:bg-band-edge-strong">Snooze</button>
        </div>
      </div>
    </div>
  );
}
