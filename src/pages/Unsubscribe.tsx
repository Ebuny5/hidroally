import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MailCheck, MailX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Status = "ask" | "unsubscribed" | "subscribed";

/** Reached from the Unsubscribe link in HidroAlly emails; the signed link stands in for sign-in. */
const Unsubscribe = () => {
  const [params] = useSearchParams();
  const u = params.get("u");
  const t = params.get("t");
  const [status, setStatus] = useState<Status>("ask");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (action: "unsubscribe" | "resubscribe") => {
    setBusy(true);
    setFailed(false);
    try {
      const { data, error } = await supabase.functions.invoke("email-unsubscribe", { body: { u, t, action } });
      if (error || !data?.success) throw new Error("not saved");
      setStatus(action === "unsubscribe" ? "unsubscribed" : "subscribed");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const Icon = status === "subscribed" ? MailCheck : MailX;

  return (
    <main className="flex justify-center items-center min-h-[100dvh] w-full auth-lilac-page p-4">
      <div className="auth-lilac-card rounded-2xl shadow-md border p-6 sm:p-8 max-w-md w-full text-center">
        <div className="mx-auto w-12 h-12 bg-primary/10 text-primary rounded-full flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
        {!u || !t ? (
          <>
            <h1 className="text-2xl font-bold text-foreground">This link is incomplete</h1>
            <p className="text-muted-foreground text-sm leading-relaxed mt-3">
              Please open the Unsubscribe link from your HidroAlly email again, or write to{" "}
              <a href="mailto:support@hidroally.com" className="text-primary font-medium hover:underline">support@hidroally.com</a>.
            </p>
          </>
        ) : status === "ask" ? (
          <>
            <h1 className="text-2xl font-bold text-foreground">Unsubscribe from HidroAlly emails?</h1>
            <p className="text-muted-foreground text-sm leading-relaxed mt-3">
              You will stop receiving HidroAlly updates and tips by email. Sign in codes and other account emails will still reach you.
            </p>
            <Button className="w-full h-14 text-base font-semibold mt-6" disabled={busy} onClick={() => save("unsubscribe")}>
              {busy ? "Saving..." : "Unsubscribe"}
            </Button>
          </>
        ) : status === "unsubscribed" ? (
          <>
            <h1 className="text-2xl font-bold text-foreground">You are unsubscribed</h1>
            <p className="text-muted-foreground text-sm leading-relaxed mt-3">
              HidroAlly will no longer email you updates and tips. Your account and your logs are unchanged.
            </p>
            <Button variant="outline" className="w-full h-14 text-base font-semibold mt-6" disabled={busy} onClick={() => save("resubscribe")}>
              {busy ? "Saving..." : "Subscribe again"}
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-foreground">You are subscribed again</h1>
            <p className="text-muted-foreground text-sm leading-relaxed mt-3">
              HidroAlly updates and tips will keep reaching your inbox.
            </p>
          </>
        )}
        {failed && (
          <p className="text-sm text-destructive mt-4" role="alert">
            We could not save your choice. Please try again, or write to support@hidroally.com.
          </p>
        )}
        <div className="pt-6 mt-6 border-t border-border">
          <Link to="/" className="text-primary text-sm hover:underline font-medium">Go to HidroAlly</Link>
        </div>
      </div>
    </main>
  );
};

export default Unsubscribe;
