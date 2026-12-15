/**
 * Fetches the Care Guide's AI wording for a signed-in person and keeps the last
 * accepted result on the device, so the guide opens instantly and offline until
 * a new log changes the Analytics behind it.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { acceptCareGuide, requestSignature, type CareGuideAI, type CareGuideRequest } from "./careGuideAI";

/** One saved guide per device; bump the version when the acceptance rules change. */
const STORE = "hidroally:care-guide-ai:v4";
/** Wording saved under earlier rules is discarded, so nobody keeps reading it. */
const RETIRED = ["hidroally:care-guide-ai:v1", "hidroally:care-guide-ai:v2", "hidroally:care-guide-ai:v3"];
try { RETIRED.forEach(key => localStorage.removeItem(key)); } catch { /* storage blocked: nothing to clear */ }

function readSaved(userId: string, signature: string): CareGuideAI | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    return saved?.userId === userId && saved?.signature === signature ? saved.guide ?? null : null;
  } catch { return null; }
}
function save(userId: string, signature: string, guide: CareGuideAI) {
  try { localStorage.setItem(STORE, JSON.stringify({ userId, signature, guide })); } catch { /* storage full or blocked: the guide still shows */ }
}

export function useCareGuideAI(userId: string | undefined, request: CareGuideRequest | null, enabled: boolean) {
  const signature = useMemo(() => (request ? requestSignature(request) : ""), [request]);
  const query = useQuery({
    queryKey: ["care-guide-ai", userId, signature],
    enabled: Boolean(enabled && userId && request),
    staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async (): Promise<CareGuideAI | null> => {
      const saved = readSaved(userId!, signature);
      if (saved) return saved;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
      const res: any = await Promise.race([
        supabase.functions.invoke("generate-care-guide", { body: request }),
        new Promise(resolve => setTimeout(() => resolve(null), 30000)),
      ]);
      if (!res || res.error) return null;
      const guide = acceptCareGuide(res.data, request!);
      if (guide) save(userId!, signature, guide);
      return guide;
    },
  });
  return { ai: query.data ?? null, pending: query.isFetching };
}
