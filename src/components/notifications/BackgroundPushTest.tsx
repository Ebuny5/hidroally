import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { isNativeApp } from '@/services/NativePermissions';

type Device = { id: string; appVersion: string; locationAvailable: boolean; updatedAt: string };
type Test = { id: string; subscription_id: string; status: string; scheduled_for: string; claimed_at: string | null; http_status: number | null; error_category: string | null; error_details: { status?: string; code?: string } | null; received: boolean | null };
type Result = { configuration: string; devices: Device[]; test: Test | null };

async function invoke(body: object) {
  const { data, error } = await supabase.functions.invoke('send-push-notification', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const details = await error.context.json().catch(() => null);
      throw new Error(details?.error || 'Unable to contact the notification server.');
    }
    throw new Error('Unable to contact the notification server. Please try again.');
  }
  return data;
}

export function BackgroundPushTest({ userId }: { userId?: string }) {
  const native = isNativeApp();
  let deviceToken: string | undefined;
  try { if (native) deviceToken = localStorage.getItem('sweatsmart:native_push:token') || undefined; } catch { /* registration will be shown as unavailable */ }
  const client = useQueryClient();
  const key = ['background-push-test', userId, native, deviceToken];
  const [chosen, setChosen] = useState<string>('');
  const [now, setNow] = useState(Date.now());
  const query = useQuery<Result>({ queryKey: key, enabled: !!userId && (!native || !!deviceToken), queryFn: () => invoke({ action: 'background_test_status', deviceToken }), refetchInterval: (q) => ['pending', 'processing'].includes(q.state.data?.test?.status || '') ? 10000 : false, refetchOnWindowFocus: true });
  const test = query.data?.test;
  useEffect(() => {
    if (!test || !['pending', 'processing'].includes(test.status)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [test?.id, test?.status]);
  const devices = query.data?.devices || [];
  const target = devices.find(d => d.id === chosen) || (devices.length === 1 ? devices[0] : undefined);
  const mutation = useMutation({ mutationFn: invoke, onSuccess: () => client.invalidateQueries({ queryKey: ['background-push-test', userId] }) });
  const busy = test?.status === 'pending' || (test?.status === 'processing' && now - new Date(test.claimed_at || test.scheduled_for).getTime() < 300000);
  const seconds = test ? Math.max(0, Math.ceil((new Date(test.scheduled_for).getTime() - now) / 1000)) : 0;

  return <Card className="p-6 bg-zinc-900 border-zinc-800 text-zinc-100 space-y-6">
    <div><h2 className="text-xl font-bold">Background Notification Test</h2>
      <p className="mt-2 text-sm text-zinc-400">Test whether HidroAlly can deliver to your Android phone while the application is closed.</p></div>
    {!userId ? <p>Sign in to test your registered Android phone.</p> : <>
      {!native && <p className="text-sm text-zinc-300">You can use this website to test your currently installed Android app. This is a real Firebase push, not a browser notification.</p>}
      {native && !deviceToken && <p role="alert">This installation has no saved Android registration. Review notification permissions, then reopen the app.</p>}
      {query.isLoading && <p>Checking Android registration…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.data && <>
        <p>Device registration: {devices.length ? 'Registered' : 'Not registered'} · Platform: Android</p>
        <p className="text-sm">Firebase configuration: {query.data.configuration === 'configured' ? 'Configured — authentication is checked when sending' : query.data.configuration === 'invalid' ? 'Invalid service-account configuration' : 'Missing'}</p>
        {!devices.length && <p className="text-sm text-zinc-400">Open the installed app once with notification permission enabled and sign in to this same account.</p>}
        {devices.length > 1 && <div className="space-y-2"><p>Choose the Android installation to test:</p>{devices.map((d, i) => <Button key={d.id} variant={chosen === d.id ? 'default' : 'outline'} className="min-h-14 w-full" onClick={() => setChosen(d.id)}>Android {i + 1} · {d.appVersion || 'Version unavailable'} · {new Date(d.updatedAt).toLocaleDateString()}</Button>)}</div>}
        {target && <p className="text-sm">App version: {target.appVersion || 'Unavailable'} · Location registration: {target.locationAvailable ? 'Available' : 'Missing (not needed for this test)'}</p>}
        <Button className="min-h-14 w-full whitespace-normal" disabled={!target || !!busy || mutation.isPending} onClick={() => mutation.mutate({ action: 'schedule_background_test', subscriptionId: target?.id, deviceToken })}>Schedule 2-Minute Background Test</Button>
        <p className="text-xs text-zinc-400">The server schedules delivery for two minutes later and checks once per minute while tests are queued. Allow up to one extra minute, plus Firebase delivery time. Climate alert limits are unchanged.</p>
        {test && <div className="space-y-3 border-t border-zinc-700 pt-4" aria-live="polite">
          <p>Scheduled test time: {new Date(test.scheduled_for).toLocaleString()}</p>
          <p>Server status: {test.status === 'accepted' ? 'FCM accepted' : test.status === 'failed' ? 'Failed' : test.status === 'pending' ? 'Waiting for scheduled worker' : busy ? 'Sending' : 'Worker result unknown — no receipt confirmed'}</p>
          {busy && <><p>{seconds > 0 ? `Target time in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Target time reached; awaiting the server result.'}</p><p>Your test notification is scheduled. Please leave HidroAlly and lock your phone. Do not force-stop the application.</p></>}
          {test.status === 'pending' && now > new Date(test.scheduled_for).getTime() + 120000 && <p role="alert">The scheduled worker is overdue. No Firebase acceptance has been recorded.</p>}
          {test.http_status != null && <p>Provider HTTP status: {test.http_status}</p>}
          {test.error_category && <p role="alert">Failure category: {test.error_category.replace(/_/g, ' ')}{test.error_details?.status ? ` · ${test.error_details.status}` : ''}{test.error_details?.code ? ` · ${test.error_details.code}` : ''}</p>}
          {test.status === 'accepted' && <><p>FCM accepted the test notification. Please confirm whether it appeared in your Android notification tray. Acceptance does not prove Android displayed it.</p>
            <Button variant="outline" className="min-h-14 w-full whitespace-normal" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'confirm_background_test', testId: test.id, received: true })}>Yes, I Received the Notification</Button>
            <Button variant="outline" className="min-h-14 w-full whitespace-normal" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: 'confirm_background_test', testId: test.id, received: false })}>No, I Did Not Receive It</Button>
            {test.received !== null && <p>Your confirmation: {test.received ? 'Received' : 'Not received — device display remains unverified'}</p>}</>}
        </div>}
      </>}
      {mutation.isError && <p role="alert">{mutation.error.message}</p>}
      <Button variant="outline" className="min-h-14 w-full" onClick={() => query.refetch()} disabled={query.isFetching || (native && !deviceToken)}>Refresh Test Result</Button>
    </>}
  </Card>;
}