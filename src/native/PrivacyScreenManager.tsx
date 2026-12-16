import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  PRIVACY_MODE_EVENT,
  applyScreenProtection,
  isPrivacyModeEnabled,
  shouldProtectScreenshots,
} from '@/services/PrivacyModeService';

/**
 * Screenshots are allowed everywhere by default. They are blocked only on
 * sign-in/password screens, or everywhere when the user turns on Privacy Mode.
 * Renders nothing and does nothing in a normal browser.
 */
const PrivacyScreenManager = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const update = () => {
      void applyScreenProtection(shouldProtectScreenshots(pathname, isPrivacyModeEnabled()));
    };
    update();
    window.addEventListener(PRIVACY_MODE_EVENT, update);
    return () => window.removeEventListener(PRIVACY_MODE_EVENT, update);
  }, [pathname]);

  return null;
};

export default PrivacyScreenManager;
