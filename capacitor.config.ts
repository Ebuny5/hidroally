import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'guru.sweatsmart.twa',
  appName: 'HidroAlly',
  webDir: 'dist',
  server: {
    // Capacitor serves the bundled app on this origin; no DNS record is needed.
    // A real hostname is accepted by the ElevenLabs and Turnstile allowlists.
    hostname: 'app.hidroally.com',
    androidScheme: 'https',
    // url: 'https://314fecde-78d0-46e2-b807-bd23305da5ba.lovableproject.com?forceHideBadge=true',
    cleartext: true,
  },
  plugins: {
    // Allowed by default; enabled only on auth screens or by user Privacy Mode.
    PrivacyScreen: {
      enable: false,
    },
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        apple: false,
        twitter: false,
      },
      logLevel: 1,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#3A7BD5',
      sound: 'beep.wav',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
