/**
 * Fetches the Care Guide's AI wording for a signed-in person and keeps it on the
 * device. The saved wording is tied to the person's logs (how many, and the newest),
 * so refreshing, signing in again or a new day never asks Gemini again: only a log
 * being added or removed does.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { acceptCareGuide, shouldRequestGuide, type CareGuideAI, type CareGuideRequest } from "./careGuideAI";

/** One saved guide per device; bump the version when the acceptance rules change. */
const STORE = "hidroally:care-guide-ai:v5";
/** Wording saved under earlier rules is discarded, so nobody keeps reading it. */
const RETIRED = ["hidroally:care-guide-ai:v1", "hidroally:care-guide-ai:v2", "hidroally:care-guide-ai:v3", "hidroally:care-guide-ai:v4"];
try { RETIRED.forEach(key => localStorage.removeItem(key)); } catch { /* storage blocked: nothing to clear */ }

type Saved = { userId: string; logs: string; guide: CareGuideAI | null; attempts: number };
function readSaved(userId: string, logs: string): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    return saved?.userId === userId && saved?.logs === logs ? saved : null;
  } catch { return null; }
}
function save(record: Saved) {
  try { localStorage.setItem(STORE, JSON.stringify(record)); } catch { /* storage full or blocked: the guide still shows */ }
}

/** logs is episodeKey() of the person's own saved logs. */
export function useCareGuideAI(userId: string | undefined, request: CareGuideRequest | null, enabled: boolean, logs: string) {
  const query = useQuery({
    queryKey: ["care-guide-ai", userId, logs],
    enabled: Boolean(enabled && userId && request),
    staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async (): Promise<CareGuideAI | null> => {
      const saved = readSaved(userId!, logs);
      if (!shouldRequestGuide(saved)) return saved?.guide ?? null;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
      // Counted before the call, so a reply that never arrives is not asked for on every refresh.
      const attempts = (saved?.attempts ?? 0) + 1;
      save({ userId: userId!, logs, guide: null, attempts });
      const res: any = await Promise.race([
        supabase.functions.invoke("generate-care-guide", { body: request }),
        new Promise(resolve => setTimeout(() => resolve(null), 30000)),
      ]);
      if (!res || res.error) return null;
      const guide = acceptCareGuide(res.data, request!);
      if (guide) save({ userId: userId!, logs, guide, attempts });
      return guide;
    },
  });
  return { ai: query.data ?? null, pending: query.isFetching };
}
