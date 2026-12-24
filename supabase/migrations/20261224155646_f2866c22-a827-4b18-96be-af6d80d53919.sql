CREATE TABLE public.email_unsubscribes (
  user_id uuid PRIMARY KEY,
  unsubscribed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.email_unsubscribes FROM anon, authenticated;
GRANT ALL ON public.email_unsubscribes TO service_role;
ALTER TABLE public.email_unsubscribes ENABLE ROW LEVEL SECURITY;