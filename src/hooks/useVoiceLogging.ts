import { useState, useRef, useEffect, useCallback } from 'react';
import { useConversation } from '@elevenlabs/react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { parseVoiceEpisode, voiceGreeting, createVoiceSaveGuard, resolveVoiceId } from '@/features/voice/voiceEpisode';
import type { BodyArea, Trigger } from '@/types';

export const isVoiceSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
export type VoiceStatus = 'CONNECTING' | 'LISTENING' | 'SPEAKING' | 'SAVING' | null;
interface Props {
  userName: string;
  country: string;
  gender?: string;
  biologicalSex?: string;
  onAnalysisComplete: (areas: BodyArea[], triggers: Trigger[], notes: string, severity: number) => Promise<boolean>;
}
export const useVoiceLogging = ({ userName, country, gender, biologicalSex, onAnalysisComplete }: Props) => {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(null);
  const [voiceError, setVoiceError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [volume, setVolume] = useState(0);
  const active = useRef(false);
  const saveGuard = useRef(createVoiceSaveGuard());
  const saving = useRef(false);
  const generation = useRef(0);
  const callback = useRef(onAnalysisComplete);
  callback.current = onAnalysisComplete;
  // ElevenLabs ends the session when it refuses a regional voice, so one retry uses the agent's own voice.
  const regionalVoice = useRef(false);
  const heard = useRef(false);
  const retryPlain = useRef(false);
  const connect = useRef<(withRegionalVoice: boolean, id: number) => Promise<void>>(async () => {});
  const fail = (message: string) => { active.current = false; setVoiceStatus(null); setVoiceError(message); };
  const conversation = useConversation({
    onConnect: () => { if (active.current) setVoiceStatus('LISTENING'); },
    onDisconnect: () => {
      if (retryPlain.current && active.current) {
        retryPlain.current = false;
        const id = generation.current;
        setVoiceStatus('CONNECTING');
        setTimeout(() => { if (active.current && id === generation.current) void connect.current(false, id); }, 0);
        return;
      }
      active.current = false;
      if (!saving.current) setVoiceStatus(null);
    },
    onError: (message) => {
      console.error('Voice conversation error:', message);
      if (active.current && regionalVoice.current && !heard.current) { regionalVoice.current = false; retryPlain.current = true; return; }
      fail('The voice conversation could not connect. Please try again, or use the form.');
    },
    onMessage: ({ message }) => { heard.current = true; setTranscript(message); },
    onModeChange: ({ mode }) => { if (active.current && !saving.current) setVoiceStatus(mode === 'speaking' ? 'SPEAKING' : 'LISTENING'); },
    clientTools: {
      save_voice_episode: async (input) => {
        if (!active.current) return 'Conversation stopped. No episode saved.';
        let episode: ReturnType<typeof parseVoiceEpisode>;
        try { episode = parseVoiceEpisode(input); }
        catch { return 'Not saved. Ask for at least one affected area and a confirmed HDSS severity from 1 to 4, then confirm all details with the user.'; }
        if (!saveGuard.current.claim()) return 'This episode was already submitted. Do not save it again.';
        saving.current = true;
        setVoiceStatus('SAVING');
        try {
          const saved = await callback.current(episode.bodyAreas, episode.triggers, episode.notes, episode.severity);
          if (!saved) {
            saveGuard.current.release();
            setVoiceError('Your episode was not saved. Please check the form and try again.');
            return 'Episode was NOT saved. Ask the user to check the form; do not claim success.';
          }
          active.current = false;
          conversation.endSession();
          return 'Episode saved successfully. The app now shows the episode report.';
        } catch {
          saveGuard.current.release();
          setVoiceError('Your episode was not saved. Please try the form.');
          return 'Episode was NOT saved. Do not claim success.';
        } finally { saving.current = false; setVoiceStatus(active.current ? 'LISTENING' : null); }
      },
    },
  });
  const stopListening = useCallback(() => {
    generation.current++;
    active.current = false;
    retryPlain.current = false;
    conversation.endSession();
    setVoiceStatus(null);
    setVolume(0);
  }, [conversation.endSession]);
  connect.current = async (withRegionalVoice, id) => {
    try {
      const { data, error } = await supabase.functions.invoke('elevenlabs-conversation-token', { body: {} });
      if (error) {
        const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new Error(details?.error || 'Voice connection unavailable. Please try again or use the form.');
      }
      if (!active.current || id !== generation.current) return;
      if (!data?.token) throw new Error('Voice connection unavailable. Please use the form.');
      regionalVoice.current = withRegionalVoice;
      heard.current = false;
      conversation.startSession({ conversationToken: data.token, connectionType: 'webrtc',
        dynamicVariables: { user_name: userName.trim().split(/\s+/)[0] || 'there', country },
        overrides: {
          agent: { firstMessage: voiceGreeting(userName) },
          ...(withRegionalVoice ? { tts: { voiceId: resolveVoiceId(country, gender, biologicalSex) } } : {}),
        },
      });
    } catch (e) {
      if (id !== generation.current) return;
      fail(e instanceof Error ? e.message : 'Unable to start voice logging. Please use the form.');
    }
  };
  const startListening = useCallback(async () => {
    if (active.current || saving.current) return;
    setVoiceError('');
    if (!isVoiceSupported()) { setVoiceError('Microphone access is unavailable here. Please use the form.'); return; }
    const id = ++generation.current;
    active.current = true;
    retryPlain.current = false;
    saveGuard.current.release();
    setTranscript('');
    setVoiceStatus('CONNECTING');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
    } catch (e) {
      if (id !== generation.current) return;
      fail(e instanceof Error && e.name === 'NotAllowedError' ? 'Please allow microphone access, or use the form.' : 'Unable to start voice logging. Please use the form.');
      return;
    }
    if (!active.current || id !== generation.current) return;
    await connect.current(true, id);
  }, []);
  useEffect(() => {
    if (!voiceStatus) return;
    const timer = setInterval(() => setVolume(conversation.getInputVolume()), 100);
    return () => clearInterval(timer);
  }, [voiceStatus, conversation.getInputVolume]);
  useEffect(() => () => { generation.current++; active.current = false; conversation.endSession(); }, [conversation.endSession]);
  return { voiceStatus, voiceError, startListening, stopListening, transcript, volume,
    isListening: voiceStatus !== null, voiceNotSupported: !isVoiceSupported() };
};
