import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Checks a HidroAlly password without touching the signed-in session: a separate
 * client that saves nothing, so the check never replaces or downgrades the
 * session already on the phone. Resolves true only for the right password.
 */
export async function verifyAccountPassword(email: string, password: string): Promise<boolean> {
  const internal = supabase as unknown as { supabaseUrl?: string; supabaseKey?: string };
  const url = internal.supabaseUrl || import.meta.env.VITE_SUPABASE_URL;
  const key = internal.supabaseKey || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Unable to verify password right now.");
  const verifyClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await verifyClient.auth.signInWithPassword({ email, password });
  if (!error) return true;
  // Only a refused password counts as wrong; anything else (no signal, server busy) is a failure to check.
  if (error.status === 400 || /invalid login credentials/i.test(error.message)) return false;
  throw error;
}
