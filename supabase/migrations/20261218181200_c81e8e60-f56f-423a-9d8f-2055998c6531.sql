-- lovable-cron-fallback-reviewed: Same bounded minute-level queue already reviewed; no permanent worker and no change to timing.
DROP FUNCTION public.schedule_background_push_test(uuid);
CREATE FUNCTION public.schedule_background_push_test(p_subscription_id uuid,p_user_id uuid) RETURNS public.background_push_tests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result public.background_push_tests; callback text;
BEGIN
 IF p_user_id IS NULL THEN RAISE EXCEPTION 'Verified user required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('background-push-tests'));
 IF NOT EXISTS(SELECT 1 FROM public.push_subscriptions WHERE id=p_subscription_id AND user_id=p_user_id AND is_active AND platform='android' AND kind='android' AND device_token IS NOT NULL AND length(device_token)>0) THEN RAISE EXCEPTION 'Active Android registration not found for this account'; END IF;
 SELECT * INTO result FROM public.background_push_tests WHERE user_id=p_user_id AND (status='pending' OR (status='processing' AND claimed_at>now()-interval '5 minutes')) ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN RETURN result; END IF;
 SELECT replace(command,'send_climate_alerts','process_background_tests') INTO callback FROM cron.job WHERE jobid=15 AND active AND command LIKE '%send_climate_alerts%' AND command LIKE '%x-cron-secret%';
 IF callback IS NULL THEN RAISE EXCEPTION 'Authenticated scheduled sender unavailable'; END IF;
 DELETE FROM public.background_push_tests WHERE created_at<now()-interval '30 days';
 INSERT INTO public.background_push_tests(user_id,subscription_id) VALUES(p_user_id,p_subscription_id) RETURNING * INTO result;
 PERFORM cron.schedule('native-background-test-queue','* * * * *',callback);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.schedule_background_push_test(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_background_push_test(uuid,uuid) TO service_role;
DROP FUNCTION public.confirm_background_push_test(uuid,boolean);
CREATE FUNCTION public.confirm_background_push_test(p_test_id uuid,p_received boolean,p_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF p_user_id IS NULL OR p_received IS NULL THEN RAISE EXCEPTION 'Verified user and receipt result required'; END IF;
 UPDATE public.background_push_tests SET received=p_received,confirmed_at=now() WHERE id=p_test_id AND user_id=p_user_id AND status='accepted';
 IF NOT FOUND THEN RAISE EXCEPTION 'Accepted test not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.confirm_background_push_test(uuid,boolean,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_background_push_test(uuid,boolean,uuid) TO service_role;