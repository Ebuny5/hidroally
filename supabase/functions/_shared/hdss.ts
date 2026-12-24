/**
 * HDSS is a whole grade from 1 to 4. An average is turned into its grade here before
 * any prompt sees it, with the same rule the app uses (hdssRound in insightEngine.ts).
 */
export const hdssGrade = (average: number): number => Math.min(4, Math.max(1, Math.round(average + 1e-9)));
