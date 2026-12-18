-- lovable-cron-fallback-reviewed: Future FCM dispatch needs minute-level timing; enqueue arms the worker and atomic claiming unschedules it after drain, avoiding permanent 1440-run daily polling.
CREATE TABLE public.background_push_tests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, subscription_id uuid REFERENCES public.push_subscriptions(id) ON DELETE SET NULL,
 scheduled_for timestamptz NOT NULL DEFAULT now()+interval '2 minutes', status text NOT NULL DEFAULT 'pending',
 claimed_at timestamptz, completed_at timestamptz, http_status integer, error_category text, error_details jsonb, fcm_message_id text,
 received boolean, confirmed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.background_push_tests TO authenticated;
GRANT ALL ON public.background_push_tests TO service_role;
ALTER TABLE public.background_push_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_test_reads ON public.background_push_tests FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE INDEX background_push_tests_user_idx ON public.background_push_tests(user_id,created_at DESC);
CREATE INDEX background_push_tests_sub_idx ON public.background_push_tests(subscription_id);
CREATE INDEX background_push_tests_due_idx ON public.background_push_tests(scheduled_for) WHERE status='pending';
CREATE TRIGGER background_push_tests_updated BEFORE UPDATE ON public.background_push_tests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.schedule_background_push_test(p_subscription_id uuid) RETURNS public.background_push_tests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result public.background_push_tests; callback text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to schedule a test'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('background-push-tests'));
 IF NOT EXISTS(SELECT 1 FROM public.push_subscriptions WHERE id=p_subscription_id AND user_id=auth.uid() AND is_active AND platform='android' AND kind='android' AND device_token IS NOT NULL AND length(device_token)>0) THEN RAISE EXCEPTION 'Active Android registration not found for this account'; END IF;
 SELECT * INTO result FROM public.background_push_tests WHERE user_id=auth.uid() AND (status='pending' OR (status='processing' AND claimed_at>now()-interval '5 minutes')) ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN RETURN result; END IF;
 SELECT replace(command,'send_climate_alerts','process_background_tests') INTO callback FROM cron.job WHERE jobid=15 AND active AND command LIKE '%send_climate_alerts%' AND command LIKE '%x-cron-secret%';
 IF callback IS NULL THEN RAISE EXCEPTION 'Authenticated scheduled sender unavailable'; END IF;
 DELETE FROM public.background_push_tests WHERE created_at<now()-interval '30 days';
 INSERT INTO public.background_push_tests(user_id,subscription_id) VALUES(auth.uid(),p_subscription_id) RETURNING * INTO result;
 PERFORM cron.schedule('native-background-test-queue','* * * * *',callback);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.schedule_background_push_test(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.schedule_background_push_test(uuid) TO authenticated;
CREATE FUNCTION public.claim_background_push_tests() RETURNS SETOF public.background_push_tests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE job_id bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('background-push-tests'));
 UPDATE public.background_push_tests SET status='failed',error_category='worker_result_unknown',completed_at=now() WHERE status='processing' AND claimed_at<now()-interval '5 minutes';
 RETURN QUERY WITH due AS (SELECT id FROM public.background_push_tests WHERE status='pending' AND scheduled_for<=now() ORDER BY scheduled_for LIMIT 50 FOR UPDATE SKIP LOCKED)
 UPDATE public.background_push_tests t SET status='processing',claimed_at=now() FROM due WHERE t.id=due.id RETURNING t.*;
 IF NOT EXISTS(SELECT 1 FROM public.background_push_tests WHERE status='pending') THEN
 SELECT jobid INTO job_id FROM cron.job WHERE jobname='native-background-test-queue';
 IF job_id IS NOT NULL THEN PERFORM cron.unschedule(job_id); END IF;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.claim_background_push_tests() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_background_push_tests() TO service_role;
CREATE FUNCTION public.confirm_background_push_test(p_test_id uuid,p_received boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR p_received IS NULL THEN RAISE EXCEPTION 'Sign in and choose a receipt result'; END IF;
 UPDATE public.background_push_tests SET received=p_received,confirmed_at=now() WHERE id=p_test_id AND user_id=auth.uid() AND status='accepted';
 IF NOT FOUND THEN RAISE EXCEPTION 'Accepted test not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.confirm_background_push_test(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_background_push_test(uuid,boolean) TO authenticated;