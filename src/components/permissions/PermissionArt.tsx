import { useEffect, useState, type ReactNode } from 'react';

export type ArtName = 'notifications' | 'location' | 'settings' | 'ready';

/**
 * Artwork can be replaced WITHOUT a new app release: put PNG/WebP files named
 * notifications.png, location.png, settings.png, ready.png in the website's
 * public/onboarding/ folder and redeploy the site. The app checks for them
 * and falls back to the built-in illustrations below if they are missing.
 */
const REMOTE_BASE = 'https://www.hidroally.com/onboarding';
const cache = new Map<ArtName, string | null>();

export const ArtImage = ({ name, fallback }: { name: ArtName; fallback: ReactNode }) => {
  const [src, setSrc] = useState<string | null>(cache.get(name) ?? null);

  useEffect(() => {
    if (cache.has(name)) return;
    let cancelled = false;
    const day = new Date().toISOString().slice(0, 10);
    const url = `${REMOTE_BASE}/${name}.png?d=${day}`;
    const img = new Image();
    const timer = window.setTimeout(() => {
      cache.set(name, null);
      img.onload = img.onerror = null;
    }, 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      cache.set(name, url);
      if (!cancelled) setSrc(url);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      cache.set(name, null);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [name]);

  return src ? (
    <img src={src} alt="" className="h-44 w-44 object-contain drop-shadow-2xl" draggable={false} />
  ) : (
    <>{fallback}</>
  );
};

const Shadow = () => <ellipse cx="100" cy="176" rx="46" ry="8" fill="#000" opacity="0.28" />;

const Defs = ({ id, from, to }: { id: string; from: string; to: string }) => (
  <defs>
    <radialGradient id={`${id}-g`} cx="35%" cy="28%" r="80%">
      <stop offset="0%" stopColor={from} />
      <stop offset="100%" stopColor={to} />
    </radialGradient>
    <linearGradient id={`${id}-s`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#fff" stopOpacity="0.55" />
      <stop offset="100%" stopColor="#fff" stopOpacity="0" />
    </linearGradient>
  </defs>
);

export const BellArt = () => (
  <svg viewBox="0 0 200 190" className="h-44 w-44" role="img" aria-label="Notification bell">
    <Defs id="bell" from="#c4b5fd" to="#6d28d9" />
    <Shadow />
    <path d="M100 26c-26 0-44 20-44 48v28c0 10-6 18-14 26h116c-8-8-14-16-14-26V74c0-28-18-48-44-48z" fill="url(#bell-g)" />
    <path d="M78 40c-12 8-18 20-18 36v26" fill="none" stroke="url(#bell-s)" strokeWidth="9" strokeLinecap="round" />
    <rect x="42" y="124" width="116" height="12" rx="6" fill="#5b21b6" />
    <circle cx="100" cy="150" r="14" fill="url(#bell-g)" />
    <circle cx="100" cy="22" r="8" fill="#a78bfa" />
    <circle cx="150" cy="46" r="15" fill="#f472b6" />
    <text x="150" y="52" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">1</text>
  </svg>
);

export const PinArt = () => (
  <svg viewBox="0 0 200 190" className="h-44 w-44" role="img" aria-label="Location pin">
    <Defs id="pin" from="#5eead4" to="#0f766e" />
    <ellipse cx="100" cy="164" rx="42" ry="10" fill="#0d9488" opacity="0.35" />
    <ellipse cx="100" cy="164" rx="22" ry="5" fill="#000" opacity="0.3" />
    <path d="M100 24c-30 0-52 22-52 52 0 38 52 86 52 86s52-48 52-86c0-30-22-52-52-52z" fill="url(#pin-g)" />
    <path d="M70 46c-12 10-18 24-16 40" fill="none" stroke="url(#pin-s)" strokeWidth="9" strokeLinecap="round" />
    <circle cx="100" cy="76" r="20" fill="#ecfeff" />
    <circle cx="100" cy="76" r="10" fill="#0f766e" />
  </svg>
);

export const SettingsArt = () => (
  <svg viewBox="0 0 200 190" className="h-44 w-44" role="img" aria-label="Phone settings">
    <Defs id="set" from="#93c5fd" to="#1d4ed8" />
    <Shadow />
    <rect x="62" y="16" width="76" height="150" rx="16" fill="#1e1b4b" />
    <rect x="68" y="24" width="64" height="134" rx="10" fill="url(#set-g)" />
    <rect x="76" y="40" width="48" height="12" rx="6" fill="#fff" opacity="0.85" />
    <rect x="76" y="64" width="30" height="8" rx="4" fill="#fff" opacity="0.5" />
    <rect x="108" y="60" width="18" height="12" rx="6" fill="#4ade80" />
    <circle cx="120" cy="66" r="4.5" fill="#fff" />
    <rect x="76" y="86" width="30" height="8" rx="4" fill="#fff" opacity="0.5" />
    <rect x="108" y="82" width="18" height="12" rx="6" fill="#4ade80" />
    <circle cx="120" cy="88" r="4.5" fill="#fff" />
    <rect x="76" y="108" width="30" height="8" rx="4" fill="#fff" opacity="0.5" />
    <rect x="108" y="104" width="18" height="12" rx="6" fill="#64748b" />
    <circle cx="114" cy="110" r="4.5" fill="#fff" />
    <path d="M68 30c-4 20-4 60 0 100" fill="none" stroke="url(#set-s)" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

export const ReadyArt = () => (
  <svg viewBox="0 0 200 190" className="h-44 w-44" role="img" aria-label="All set">
    <Defs id="ok" from="#86efac" to="#15803d" />
    <Shadow />
    <path d="M100 18l64 22v44c0 40-28 66-64 84-36-18-64-44-64-84V40z" fill="url(#ok-g)" />
    <path d="M62 34c-14 8-22 20-22 40" fill="none" stroke="url(#ok-s)" strokeWidth="8" strokeLinecap="round" />
    <path d="M70 96l22 22 40-46" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
