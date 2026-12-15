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
  const conversation = useConversation({
    onConnect: () => { if (active.current) setVoiceStatus('LISTENING'); },
    onDisconnect: () => { active.current = false; if (!saving.current) setVoiceStatus(null); },
    onError: () => {
      active.current = false;
      setVoiceStatus(null);
      setVoiceError('The voice conversation could not connect. Please try again, or use the form.');
    },
    onMessage: ({ message }) => setTranscript(message),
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
    conversation.endSession();
    setVoiceStatus(null);
    setVolume(0);
  }, [conversation.endSession]);
  const startListening = useCallback(async () => {
    if (active.current || saving.current) return;
    setVoiceError('');
    if (!isVoiceSupported()) { setVoiceError('Microphone access is unavailable here. Please use the form.'); return; }
    const id = ++generation.current;
    active.current = true;
    saveGuard.current.release();
    setTranscript('');
    setVoiceStatus('CONNECTING');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(t => t.stop());
      if (!active.current || id !== generation.current) return;
      const { data, error } = await supabase.functions.invoke('elevenlabs-conversation-token', { body: {} });
      if (error) {
        const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new Error(details?.error || 'Voice connection unavailable. Please try again or use the form.');
      }
      if (!active.current || id !== generation.current) return;
      if (!data?.token) throw new Error('Voice connection unavailable. Please use the form.');
      conversation.startSession({ conversationToken: data.token, connectionType: 'webrtc',
        dynamicVariables: { user_name: userName.trim().split(/\s+/)[0] || 'there', country },
        overrides: {
          agent: { firstMessage: voiceGreeting(userName) },
          tts: { voiceId: resolveVoiceId(country, gender, biologicalSex) },
        },
      });
    } catch (e) {
      if (id !== generation.current) return;
      active.current = false;
      setVoiceStatus(null);
      setVoiceError(e instanceof Error && e.name === 'NotAllowedError' ? 'Please allow microphone access, or use the form.' : e instanceof Error ? e.message : 'Unable to start voice logging. Please use the form.');
    }
  }, [conversation.startSession, userName, country, gender, biologicalSex]);
  useEffect(() => {
    if (!voiceStatus) return;
    const timer = setInterval(() => setVolume(conversation.getInputVolume()), 100);
    return () => clearInterval(timer);
  }, [voiceStatus, conversation.getInputVolume]);
  useEffect(() => () => { generation.current++; active.current = false; conversation.endSession(); }, [conversation.endSession]);
  return { voiceStatus, voiceError, startListening, stopListening, transcript, volume,
    isListening: voiceStatus !== null, voiceNotSupported: !isVoiceSupported() };
};
