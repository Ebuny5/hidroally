export function eligibleForNewYearEmail(confirmed: boolean, email: string | undefined, unsubscribed: boolean, alreadyClaimed: boolean): boolean {
  return confirmed && !!email && !unsubscribed && !alreadyClaimed;
}