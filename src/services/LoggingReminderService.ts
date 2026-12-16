import { cancelNativeCheckInReminders } from './NativeNotificationBridge';

// Keep logging metadata for the existing Home and episode-save consumers.
export const LAST_LOG_TIME_KEY = 'sweatsmart_last_log_time';
export const ONBOARDING_TIME_KEY = 'sweatsmart_onboarding_time';
export const CURRENT_HDSS_KEY = 'sweatsmart_current_hdss';

/** Compatibility facade: check-in reminders are disabled, logging remains available. */
export const loggingReminderService = {
  async checkForDueLog(): Promise<void> { await cancelNativeCheckInReminders(); },
  handleLogSaved(): void { localStorage.setItem(LAST_LOG_TIME_KEY, Date.now().toString()); },
  forceCheck(): void { void cancelNativeCheckInReminders(); },
  async scheduleTestReminder(_delayMs: number): Promise<void> { await cancelNativeCheckInReminders(); },
  cleanup(): void {},
};
