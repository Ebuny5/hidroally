CREATE TABLE public.lifecycle_email_deliveries (
  user_id uuid NOT NULL,
  kind text NOT NULL,
  status text NOT NULL DEFAULT 'sending',
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  PRIMARY KEY (user_id, kind)
);
REVOKE ALL ON public.lifecycle_email_deliveries FROM anon, authenticated;
GRANT ALL ON public.lifecycle_email_deliveries TO service_role;
ALTER TABLE public.lifecycle_email_deliveries ENABLE ROW LEVEL SECURITY;