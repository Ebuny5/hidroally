import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';

const APP_HOSTS = new Set(['hidroally.com', 'www.hidroally.com']);

/** Route verified hidroally.com Android App Links inside the native app. */
const NativeDeepLinks = () => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let active = true;
    let subscription: { remove: () => Promise<void> } | undefined;

    const openUrl = (url: string) => {
      try {
        const target = new URL(url);
        if (!APP_HOSTS.has(target.hostname)) return;
        // Preserve query parameters and the hash carrying Supabase auth tokens.
        navigate(`${target.pathname}${target.search}${target.hash}`, { replace: true });
        if (target.hash.includes('access_token')) window.location.hash = target.hash;
      } catch {
        // Ignore malformed external URLs.
      }
    };

    const listen = async () => {
      const { App } = await import('@capacitor/app');
      const handle = await App.addListener('appUrlOpen', ({ url }) => openUrl(url));
      if (!active) {
        void handle.remove();
        return;
      }
      subscription = handle;

      // appUrlOpen covers warm starts; getLaunchUrl covers a cold App Link open.
      const launch = await App.getLaunchUrl();
      if (active && launch?.url) openUrl(launch.url);
    };

    void listen();
    return () => {
      active = false;
      if (subscription) void subscription.remove();
    };
  }, [navigate]);

  return null;
};

export default NativeDeepLinks;
