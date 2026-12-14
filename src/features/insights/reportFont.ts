/**
 * The doctor's report typeface: a Latin subset of IBM Plex Sans (SIL Open Font License,
 * see src/assets/fonts/LICENSE.txt). Its capital I has serifs and its lowercase l a tail,
 * so "Iontophoresis" and "AI" cannot be misread, which Helvetica and Inter allow.
 * Loaded only when a report is made, so it adds nothing to other pages.
 */
import regularUrl from "@/assets/fonts/ReportSans-Regular.ttf?url";
import boldUrl from "@/assets/fonts/ReportSans-Bold.ttf?url";

export interface ReportFonts { regular: string; bold: string }

async function base64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Report font unavailable");
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

let cached: Promise<ReportFonts> | null = null;
export function loadReportFonts(): Promise<ReportFonts> {
  cached ??= Promise.all([base64(regularUrl), base64(boldUrl)])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch(err => { cached = null; throw err; });
  return cached;
}
