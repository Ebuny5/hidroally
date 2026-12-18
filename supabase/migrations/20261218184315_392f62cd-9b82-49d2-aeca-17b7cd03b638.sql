-- lovable-cron-fallback-reviewed: Same bounded minute-level queue; expiry also stops abandoned jobs, preventing permanent 1440-run daily polling.
CREATE FUNCTION public.expire_background_push_tests() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('background-push-tests'));
 UPDATE public.background_push_tests SET status='failed',error_category='scheduled_worker_timeout',completed_at=now() WHERE status='pending' AND scheduled_for<now()-interval '5 minutes';
 UPDATE public.background_push_tests SET status='failed',error_category='worker_result_unknown',completed_at=now() WHERE status='processing' AND claimed_at<now()-interval '5 minutes';
 IF NOT EXISTS(SELECT 1 FROM public.background_push_tests WHERE status='pending') AND EXISTS(SELECT 1 FROM cron.job WHERE jobname='native-background-test-queue') THEN
 PERFORM cron.unschedule('native-background-test-queue');
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.expire_background_push_tests() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_background_push_tests() TO service_role;
CREATE OR REPLACE FUNCTION public.schedule_background_push_test(p_subscription_id uuid,p_user_id uuid) RETURNS public.background_push_tests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result public.background_push_tests; callback text;
BEGIN
 IF p_user_id IS NULL THEN RAISE EXCEPTION 'Verified user required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('background-push-tests'));
 IF NOT EXISTS(SELECT 1 FROM public.push_subscriptions WHERE id=p_subscription_id AND user_id=p_user_id AND is_active AND platform='android' AND kind='android' AND device_token IS NOT NULL AND length(device_token)>0) THEN RAISE EXCEPTION 'Active Android registration not found for this account'; END IF;
 PERFORM public.expire_background_push_tests();
 SELECT * INTO result FROM public.background_push_tests WHERE user_id=p_user_id AND (status='pending' OR (status='processing' AND claimed_at>now()-interval '5 minutes')) ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN RETURN result; END IF;
 SELECT replace(command,'send_climate_alerts','process_background_tests') INTO callback FROM cron.job WHERE jobname='climate-alerts-60min' AND active AND command LIKE '%send_climate_alerts%' AND command LIKE '%x-cron-secret%';
 IF callback IS NULL THEN RAISE EXCEPTION 'Authenticated scheduled sender unavailable'; END IF;
 DELETE FROM public.background_push_tests WHERE created_at<now()-interval '30 days';
 INSERT INTO public.background_push_tests(user_id,subscription_id) VALUES(p_user_id,p_subscription_id) RETURNING * INTO result;
 PERFORM cron.schedule('native-background-test-queue','* * * * *','SELECT public.expire_background_push_tests(); ' || callback);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.schedule_background_push_test(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_background_push_test(uuid,uuid) TO service_role;