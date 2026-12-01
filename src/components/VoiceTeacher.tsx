import { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, AudioLines, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useChat } from '../lib/chatStore';
import { useApp } from '../store';
import { canListen, canSpeak, listen, prepareVoice, speak, stopSpeaking } from '../lib/voice';

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';

export default function VoiceTeacher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useApp((s) => s.settings);
  const { messages } = useChat();
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const activeRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const ignoreListenEndRef = useRef(false);
  const transcriptRef = useRef('');
  const stopListenRef = useRef<(() => void) | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const previousStyleRef = useRef<ReturnType<typeof useChat.getState>['style'] | null>(null);
  const startAttemptRef = useRef(0);

  const stopTeacher = () => {
    startAttemptRef.current += 1;
    activeRef.current = false;
    setActive(false);
    setPhase('idle');
    setSpeakerMuted(false);
    speakerMutedRef.current = false;
    setMicMuted(false);
    ignoreListenEndRef.current = true;
    stopListenRef.current?.();
    stopListenRef.current = null;
    stopSpeaking();
    if (previousStyleRef.current !== null) {
      useChat.getState().setStyle(previousStyleRef.current);
      previousStyleRef.current = null;
    }
  };

  const handleTranscript = async (heard: string) => {
    setPhase('thinking');
    const chat = useChat.getState();
    const before = chat.messages.length;
    await chat.send(heard);
    const after = useChat.getState();
    const last = after.messages[after.messages.length - 1];
    if (!activeRef.current) return;
    if (after.messages.length <= before || last?.role !== 'assistant') {
      setError(after.error ?? 'لم يصل رد من المعلّم. تحقق من اتصال الإنترنت وتفعيل خدمة الذكاء الاصطناعي.');
      stopTeacher();
      return;
    }
    if (speakerMutedRef.current) {
      startListeningRef.current();
      return;
    }
    setPhase('speaking');
    speak(last.content, {
      onEnd: () => { if (activeRef.current) startListeningRef.current(); else setPhase('idle'); },
      onError: (message) => { setError(message); stopTeacher(); },
    }, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft' });
  };

  const startListening = () => {
    if (!activeRef.current) return;
    transcriptRef.current = '';
    setError(null);
    setPhase('listening');
    setMicMuted(false);
    ignoreListenEndRef.current = false;
    stopListenRef.current = listen({
      onText: text => { transcriptRef.current = text; },
      onEnd: () => {
        stopListenRef.current = null;
        if (ignoreListenEndRef.current) { ignoreListenEndRef.current = false; return; }
        if (!activeRef.current) return;
        const heard = transcriptRef.current.trim();
        if (!heard) {
          setError('لم ألتقط كلامك. اضغط اتصال بالمدرّس للمحاولة من جديد.');
          stopTeacher();
          return;
        }
        void handleTranscript(heard);
      },
      onError: message => setError(message),
    });
  };
  startListeningRef.current = startListening;

  const closeCall = () => { stopTeacher(); onClose(); };

  const toggleMicrophone = () => {
    if (!activeRef.current) return;
    if (phase === 'listening') {
      ignoreListenEndRef.current = true;
      transcriptRef.current = '';
      stopListenRef.current?.();
      stopListenRef.current = null;
      setMicMuted(true);
      setPhase('idle');
      return;
    }
    if (phase === 'speaking') stopSpeaking();
    // Pressing the microphone while Daleel speaks interrupts playback immediately
    // and starts a fresh recognition turn without ending the call.
    startListeningRef.current();
  };

  const toggleSpeaker = () => {
    const next = !speakerMutedRef.current;
    speakerMutedRef.current = next;
    setSpeakerMuted(next);
    if (next && phase === 'speaking') {
      stopSpeaking();
      startListeningRef.current();
    }
  };

  const toggle = async () => {
    if (activeRef.current) { stopTeacher(); return; }
    if (!canListen() || !canSpeak()) {
      setError('الصوت غير مدعوم في هذه البيئة. حدّث التطبيق أو افتح المنصة بمتصفح Chrome حديث.');
      return;
    }
    const attempt = ++startAttemptRef.current;
    try {
      setError(null);
      await prepareVoice();
      // Closing the dialog or starting a newer attempt while permissions are pending
      // must not resurrect a call after the user has cancelled it.
      if (attempt !== startAttemptRef.current || activeRef.current) return;
      previousStyleRef.current = useChat.getState().style;
      useChat.getState().setStyle('voice_teacher');
      activeRef.current = true;
      speakerMutedRef.current = false;
      setSpeakerMuted(false);
      setMicMuted(false);
      setActive(true);
      setPhase('speaking');
      speak('أنا دليل، المساعد الذكي الرسمي داخل مسار، التابع لمنظومة أثير.', {
        onEnd: () => { if (activeRef.current) startListeningRef.current(); },
        onError: message => { setError(message); stopTeacher(); },
      }, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft' });
    } catch (cause) {
      if (attempt === startAttemptRef.current && !activeRef.current) {
        setError(cause instanceof Error ? cause.message : 'تعذّر تهيئة الميكروفون والصوت. تحقق من أذونات التطبيق.');
      }
    }
  };

  useEffect(() => () => {
    startAttemptRef.current += 1;
    activeRef.current = false;
    stopListenRef.current?.();
    stopSpeaking();
    if (previousStyleRef.current !== null) useChat.getState().setStyle(previousStyleRef.current);
  }, []);

  const status = phase === 'listening' ? 'يستمع إليك الآن' : phase === 'thinking' ? 'يحضّر إجابة لك' : phase === 'speaking' ? 'يتحدث معك الآن' : 'محادثة صوتية مباشرة مع دليل';
  if (!open) return null;
  const latestMessages = messages.slice(-4);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#070910]/95 px-4 py-6 text-white backdrop-blur-xl" role="dialog" aria-modal="true" aria-label="مكالمة صوتية مع دليل">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className={`absolute left-1/2 top-[28%] h-72 w-72 -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-700 ${active ? 'bg-slate-300/15 opacity-100' : 'bg-slate-500/15 opacity-70'}`} />
      </div>
      <section className="relative flex max-h-full w-full max-w-md flex-col items-center">
        <header className="flex w-full items-center justify-between">
          <button type="button" onClick={closeCall} aria-label="إغلاق شاشة المكالمة" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/5 text-white/75 transition hover:bg-white/10">×</button>
          <div className="text-center">
            <p className="text-sm font-bold tracking-wide">دليل</p>
            <p className="mt-0.5 text-[11px] text-white/45">المساعد الصوتي الرسمي لمسار</p>
          </div>
          <span className="h-10 w-10" />
        </header>
        <div className="flex flex-1 flex-col items-center justify-center py-8">
          <div className="relative mb-8 grid h-44 w-44 place-items-center">
            {active && <span className={`absolute inset-0 rounded-full border border-slate-300/30 ${phase === 'listening' ? 'animate-ping' : 'animate-pulse'}`} />}
            <span className={`absolute inset-3 rounded-full border border-white/10 ${active ? 'bg-slate-300/10 shadow-[0_0_70px_rgba(203,213,225,0.16)]' : 'bg-slate-400/10 shadow-[0_0_70px_rgba(148,163,184,0.16)]'}`} />
            <span className={`relative grid h-28 w-28 place-items-center rounded-full border border-white/15 bg-gradient-to-br from-[#342052] to-[#142f43] shadow-2xl ${active && (phase === 'listening' || phase === 'speaking') ? 'scale-105' : ''} transition-transform duration-500`}>
              <AudioLines size={44} className={active ? 'text-slate-100' : 'text-slate-300'} />
            </span>
          </div>
          <h2 className="text-2xl font-bold">دليل</h2>
          <p className={`mt-3 rounded-full border px-4 py-2 text-sm ${active ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-white/5 text-white/60'}`} role="status">
            {active ? status : 'جاهز لبدء المكالمة'}
          </p>
          {latestMessages.length > 0 && (
            <div className="mt-7 max-h-36 w-full space-y-2 overflow-y-auto px-1">
              {latestMessages.map((message, index) => (
                <p key={index} className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${message.role === 'user' ? 'bg-white/10 text-white/80' : 'bg-emerald-400/10 text-emerald-100'}`}>
                  <span className="mb-1 block text-[10px] opacity-55">{message.role === 'user' ? 'أنت' : 'دليل'}</span>
                  {message.content}
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="w-full pb-5">
          {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-center text-xs text-red-200">{error}</p>}
          <div className="flex items-center justify-center gap-8">
            <button type="button" onClick={toggleMicrophone} disabled={!active || phase === 'thinking'} aria-pressed={micMuted} aria-label={phase === 'listening' ? 'كتم الميكروفون' : phase === 'speaking' ? 'مقاطعة دليل والاستماع' : 'تشغيل الميكروفون'} className={`flex flex-col items-center gap-2 disabled:opacity-40 ${micMuted ? 'text-amber-200' : 'text-white/75'}`}>
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10">{micMuted ? <MicOff size={19} /> : <Mic size={19} />}</span>
              <span className="text-[10px] text-white/55">{phase === 'speaking' ? 'مقاطعة' : micMuted ? 'تشغيل الميكروفون' : phase === 'listening' ? 'كتم الميكروفون' : 'الميكروفون'}</span>
            </button>
            <button type="button" onClick={active ? stopTeacher : () => void toggle()} className={`grid h-[76px] w-[76px] place-items-center rounded-full text-white shadow-xl transition active:scale-95 ${active ? 'bg-red-500 shadow-red-500/25 hover:bg-red-600' : 'bg-emerald-500 shadow-emerald-500/25 hover:bg-emerald-600'}`} aria-label={active ? 'إنهاء المكالمة' : 'بدء المكالمة'}>
              {active ? <PhoneOff size={29} /> : <Phone size={29} />}
            </button>
            <button type="button" onClick={toggleSpeaker} disabled={!active} aria-pressed={speakerMuted} aria-label={speakerMuted ? 'تشغيل صوت دليل' : 'كتم صوت دليل'} className={`flex flex-col items-center gap-2 disabled:opacity-40 ${speakerMuted ? 'text-amber-200' : 'text-white/75'}`}>
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10">{speakerMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}</span>
              <span className="text-[10px] text-white/55">{speakerMuted ? 'تشغيل الصوت' : 'كتم الصوت'}</span>
            </button>
          </div>
          <p className="mt-5 text-center text-[10px] leading-5 text-white/35">تحتاج المكالمة إلى إذن الميكروفون واتصال بالإنترنت. في Android يستخدم التطبيق خدمات الصوت الأصلية في الجهاز.</p>
        </div>
      </section>
    </div>
  );
}
