import { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, AudioLines, Mic, MicOff, X, Clock3, Volume2, VolumeX, MessageSquareText, LoaderCircle } from 'lucide-react';
import { useChat } from '../lib/chatStore';
import { useApp } from '../store';
import { canListen, canSpeak, listen, monitorVoiceActivity, prepareVoice, speak, stopSpeaking } from '../lib/voice';

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'error';
const COPY: Record<Phase, { title: string; hint: string }> = {
  idle: { title: 'جاهز للمكالمة', hint: 'اضغط اتصال وابدأ الحديث مع دليل' },
  listening: { title: 'دليل يستمع إليك', hint: 'تحدث بوضوح، وسأتابع كلامك' },
  thinking: { title: 'دليل يفكر', hint: 'أحلل سؤالك وأجهز الإجابة' },
  speaking: { title: 'دليل يتحدث', hint: 'يمكنك مقاطعتي في أي وقت' },
  paused: { title: 'الميكروفون متوقف', hint: 'فعّل الميكروفون للمتابعة' },
  error: { title: 'تعذّر إكمال الخطوة', hint: 'راجع رسالة الخطأ وحاول مجدداً' },
};
const duration = (n: number) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

export default function VoiceTeacher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useApp(s => s.settings);
  const updateSettings = useApp(s => s.updateSettings);
  const { messages, extraUsagePending, continueWithExtraUsage, cancelExtraUsage } = useChat();
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [lastHeard, setLastHeard] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [showChat, setShowChat] = useState(true);
  const activeRef = useRef(false);
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const transcriptRef = useRef('');
  const startedAtRef = useRef<number | null>(null);
  const stopListenRef = useRef<(() => void) | null>(null);
  const stopVadRef = useRef<(() => void) | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const previousStyleRef = useRef<ReturnType<typeof useChat.getState>['style'] | null>(null);
  const handleHeardRef = useRef<(text: string) => Promise<void>>(async () => {});

  const stopCall = () => {
    activeRef.current = false;
    startedAtRef.current = null;
    setActive(false);
    setPhase('idle');
    setElapsed(0);
    setTranscript('');
    stopListenRef.current?.();
    stopListenRef.current = null;
    stopVadRef.current?.();
    stopVadRef.current = null;
    stopSpeaking();
    if (previousStyleRef.current !== null) {
      useChat.getState().setStyle(previousStyleRef.current);
      previousStyleRef.current = null;
    }
  };

  const startListening = () => {
    if (!activeRef.current || micMutedRef.current) return;
    stopListenRef.current?.();
    transcriptRef.current = '';
    setTranscript('');
    setError(null);
    setPhase('listening');
    let recognitionFailed = false;
    stopListenRef.current = listen({
      onText: text => { transcriptRef.current = text; setTranscript(text); },
      onEnd: () => {
        stopListenRef.current = null;
        if (!activeRef.current || micMutedRef.current || recognitionFailed) return;
        const heard = transcriptRef.current.trim();
        if (heard) void handleHeardRef.current(heard);
        else {
          setPhase('error');
          setError('لم ألتقط كلاماً واضحاً. اضغط «إعادة الاستماع» وحاول مجدداً.');
        }
      },
      onError: message => {
        recognitionFailed = true;
        if (activeRef.current) {
          setError(message);
          setPhase('error');
        }
      },
    });
  };
  startListeningRef.current = startListening;

  handleHeardRef.current = async (heard: string) => {
    if (!activeRef.current) return;
    const chat = useChat.getState();
    if (chat.loading) {
      setError('هناك رد سابق قيد المعالجة. انتظر لحظة ثم أعد الاستماع.');
      setPhase('error');
      return;
    }
    setLastHeard(heard);
    setTranscript('');
    setError(null);
    setPhase('thinking');
    const before = chat.messages.length;
    await chat.send(heard);
    if (!activeRef.current) return;
    if (useChat.getState().extraUsagePending) {
      setError('وصلت إلى حد الاستخدام المجاني. اختر المتابعة بموافقتك أو الإلغاء؛ لن أستخدم الرصيد الإضافي تلقائياً.');
      setPhase('error');
      return;
    }
    const added = useChat.getState().messages.slice(before);
    const reply = [...added].reverse().find(item => item.role === 'assistant');
    if (!reply) {
      setError(useChat.getState().error || 'لم يصل رد من دليل. بقي سؤالك محفوظاً في المحادثة؛ تحقق من الاتصال ثم أعد المحاولة.');
      setPhase('error');
      return;
    }
    if (speakerMutedRef.current) {
      if (micMutedRef.current) setPhase('paused');
      else startListeningRef.current();
      return;
    }
    setPhase('speaking');
    speak(reply.content, {
      onEnd: () => { if (!activeRef.current) return; if (micMutedRef.current) setPhase('paused'); else startListeningRef.current(); },
      onError: message => { if (activeRef.current) { setError(message); setPhase('error'); } },
    }, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft', rate: settings.voiceRate ?? 1 });
  };

  const startCall = async () => {
    if (activeRef.current) return;
    if (!canListen() || !canSpeak()) {
      setError('الصوت غير مدعوم هنا. استخدم إصدار Android حديثاً أو متصفح Chrome.');
      setPhase('error');
      return;
    }
    try {
      setError(null);
      setLastHeard('');
      setElapsed(0);
      setMicMuted(false);
      setSpeakerMuted(false);
      micMutedRef.current = false;
      speakerMutedRef.current = false;
      await prepareVoice();
      if (useChat.getState().loading) {
        setError('هناك إجابة سابقة قيد التحميل. انتظر اكتمالها قبل بدء المكالمة.');
        return;
      }
      previousStyleRef.current = useChat.getState().style;
      useChat.getState().setStyle('voice_teacher');
      activeRef.current = true;
      startedAtRef.current = Date.now();
      setActive(true);
      setPhase('speaking');
      speak('أنا دليل، مساعدك الذكي في مسار. تفضل، كيف أستطيع مساعدتك؟', {
        onEnd: () => { if (activeRef.current) startListeningRef.current(); },
        onError: message => { if (activeRef.current) { setError(message); setPhase('error'); } },
      }, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft', rate: settings.voiceRate ?? 1 });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر تهيئة الصوت. تحقق من أذونات الميكروفون وخدمة الصوت.');
      setPhase('error');
    }
  };

  const interrupt = () => {
    if (!activeRef.current || phase !== 'speaking') return;
    stopSpeaking();
    stopVadRef.current?.();
    stopVadRef.current = null;
    startListeningRef.current();
  };

  const toggleMic = () => {
    const next = !micMutedRef.current;
    micMutedRef.current = next;
    setMicMuted(next);
    if (next) {
      stopListenRef.current?.();
      stopListenRef.current = null;
      stopVadRef.current?.();
      stopVadRef.current = null;
      setTranscript('');
      setPhase('paused');
    } else if (activeRef.current && phase !== 'speaking') startListeningRef.current();
  };

  const toggleSpeaker = () => {
    const next = !speakerMutedRef.current;
    speakerMutedRef.current = next;
    setSpeakerMuted(next);
    if (next) {
      stopSpeaking();
      if (activeRef.current) {
        if (micMutedRef.current) setPhase('paused');
        else startListeningRef.current();
      }
    } else if (activeRef.current && !micMutedRef.current && phase !== 'speaking') {
      startListeningRef.current();
    }
  };

  useEffect(() => {
    if (!active || phase !== 'speaking' || micMuted) {
      stopVadRef.current?.();
      stopVadRef.current = null;
      return;
    }
    let cancelled = false;
    void monitorVoiceActivity({ onSpeechStart: () => {
      if (!activeRef.current || micMutedRef.current) return;
      stopVadRef.current?.();
      stopVadRef.current = null;
      stopSpeaking();
      startListeningRef.current();
    }}).then(dispose => {
      if (cancelled) dispose();
      else stopVadRef.current = dispose;
    }).catch(() => {
      // Manual interruption remains available if background microphone monitoring is unsupported.
    });
    return () => {
      cancelled = true;
      stopVadRef.current?.();
      stopVadRef.current = null;
    };
  }, [active, phase, micMuted]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (startedAtRef.current !== null) setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => () => {
    activeRef.current = false;
    startedAtRef.current = null;
    stopListenRef.current?.();
    stopVadRef.current?.();
    stopSpeaking();
    if (previousStyleRef.current !== null) useChat.getState().setStyle(previousStyleRef.current);
  }, []);

  if (!open) return null;
  const recent = messages.slice(-6);
  const bars = Array.from({ length: 33 }, (_, i) => i);
  const copy = micMuted && active ? COPY.paused : COPY[phase];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-[#061426] px-3 py-3 text-white" role="dialog" aria-modal="true" aria-label="مكالمة صوتية مع دليل" dir="rtl">
      <style>{'@keyframes dalil-call-wave{0%,100%{transform:scaleY(.22);opacity:.35}50%{transform:scaleY(1);opacity:1}}@keyframes dalil-call-pulse{0%,100%{transform:scale(.96);opacity:.55}50%{transform:scale(1.04);opacity:1}}@media(prefers-reduced-motion:reduce){.dalil-call-motion{animation:none!important}}'}</style>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -top-32 right-[-5rem] h-80 w-80 rounded-full bg-sky-500/15 blur-[100px]" />
        <div className="absolute -bottom-32 left-[-5rem] h-96 w-96 rounded-full bg-blue-700/20 blur-[110px]" />
      </div>
      <section className="relative flex h-full w-full max-w-md flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 py-2">
          <button type="button" onClick={() => { stopCall(); onClose(); }} aria-label={active ? 'إنهاء المكالمة وإغلاق النافذة' : 'إغلاق نافذة المكالمة'} className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/75"><X size={19} /></button>
          <div className="text-center">
            <div className="flex items-center justify-center gap-2"><span className={'h-2 w-2 rounded-full ' + (active ? 'bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,.75)]' : 'bg-white/35')} /><p className="text-sm font-extrabold">مكالمة صوتية</p></div>
            <p className="mt-1 text-[10px] text-sky-100/55">دليل · مساعدك الذكي في مسار</p>
          </div>
          <div className="flex h-11 min-w-[82px] items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 text-xs tabular-nums text-white/75" dir="ltr"><Clock3 size={13} className="text-sky-300" />{duration(elapsed)}</div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-1 pb-3 pt-2">
          <div className="relative my-2 grid h-40 w-40 shrink-0 place-items-center">
            {active && <span className="dalil-call-motion absolute inset-0 rounded-full border border-sky-300/25" style={{ animation: 'dalil-call-pulse 2.8s ease-in-out infinite' }} />}
            <span className="absolute inset-3 rounded-full border border-sky-200/15" />
            <div className="relative grid h-32 w-32 place-items-center rounded-full border border-sky-100/20 bg-gradient-to-br from-[#1d5686] via-[#123b66] to-[#0b2342] shadow-[0_20px_70px_rgba(0,0,0,.38),inset_0_1px_0_rgba(255,255,255,.2)]">
              <div className="absolute inset-2 rounded-full border border-white/10" />
              {phase === 'thinking' ? <LoaderCircle size={42} className="animate-spin text-sky-100" /> : <AudioLines size={48} strokeWidth={1.35} className="text-sky-100" />}
            </div>
          </div>
          <h1 className="text-2xl font-bold">دليل</h1>
          <p className="mt-1 text-xs text-sky-100/50">مساعدك الذكي في مسار</p>
          <div className="mt-3 w-full max-w-xs">
            <p className="mb-2 text-center text-[11px] font-semibold text-sky-100/60">اختر صوت دليل</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={settings.voiceGender === 'male'} onClick={() => void updateSettings({ voiceGender: 'male' })} className={'rounded-xl border px-2 py-2.5 text-xs font-bold transition ' + (settings.voiceGender === 'male' ? 'border-sky-200/50 bg-sky-300/20 text-white' : 'border-white/10 bg-white/[0.04] text-sky-100/65')}>صوت رجالي</button>
              <button type="button" aria-pressed={settings.voiceGender === 'female'} onClick={() => void updateSettings({ voiceGender: 'female' })} className={'rounded-xl border px-2 py-2.5 text-xs font-bold transition ' + (settings.voiceGender === 'female' ? 'border-sky-200/50 bg-sky-300/20 text-white' : 'border-white/10 bg-white/[0.04] text-sky-100/65')}>صوت نسائي</button>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-sky-100/35">يُطبّق الاختيار على الرد التالي</p>
          </div>
          <div className="mt-4 flex w-full max-w-xs items-center justify-center gap-2 rounded-full border border-sky-200/15 bg-sky-200/[0.07] px-4 py-3" role="status" aria-live="polite">
            <span className={'h-2 w-2 rounded-full ' + (active ? 'bg-sky-300' : 'bg-white/30')} />
            <span className="text-sm font-bold">{copy.title}</span>
          </div>
          <p className="mt-2 min-h-5 text-center text-xs leading-6 text-sky-100/50">{copy.hint}</p>
          <div className="mt-3 flex h-9 items-center justify-center gap-[3px]" aria-label="مؤشر نشاط الصوت">
            {bars.map(i => {
              const moving = active && !micMuted && (phase === 'listening' || phase === 'speaking');
              return <span key={i} className="w-[3px] rounded-full bg-gradient-to-t from-blue-500 to-cyan-200" style={{ height: 7 + ((i * 11) % 22), opacity: moving ? .9 : .22, transformOrigin: 'center', animation: moving ? 'dalil-call-wave ' + (0.55 + (i % 6) * .1) + 's ease-in-out ' + ((i % 8) * -.1) + 's infinite' : 'none' }} />;
            })}
          </div>
          {transcript && phase === 'listening' && <div className="mt-3 w-full rounded-2xl border border-cyan-200/20 bg-cyan-300/[0.07] p-3"><p className="mb-1 text-[10px] font-bold text-cyan-200/75">ما التقطه دليل</p><p className="text-sm leading-7">{transcript}</p></div>}
          {lastHeard && <div className="mt-3 w-full rounded-2xl border border-white/10 bg-white/[0.045] p-3"><p className="mb-1 text-[10px] text-white/45">آخر ما قلته</p><p className="text-sm leading-6 text-white/85">{lastHeard}</p></div>}
          <div className="mt-4 w-full">
            <button type="button" onClick={() => setShowChat(v => !v)} className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2.5 text-xs font-bold text-sky-100/80"><span className="flex items-center gap-2"><MessageSquareText size={15} /> سجل المحادثة ({messages.length})</span><span>{showChat ? 'إخفاء' : 'عرض'}</span></button>
            {showChat && <div className="mt-2 max-h-36 space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-black/15 p-3">
              {recent.length ? recent.map((m, i) => <div key={i} className={'text-sm leading-6 ' + (m.role === 'user' ? 'text-sky-100/75' : 'text-white/90')}><p className="mb-0.5 text-[10px] font-bold text-sky-300/70">{m.role === 'user' ? 'أنت' : 'دليل'}</p><p>{m.content}</p></div>) : <p className="py-3 text-center text-xs text-white/35">ستظهر رسائلك وردود دليل هنا بعد بدء الحديث.</p>}
            </div>}
          </div>
        </main>

        <footer className="shrink-0 border-t border-white/10 pb-2 pt-3">
          {extraUsagePending && (
            <div className="mb-3 rounded-xl border border-amber-200/25 bg-amber-300/10 p-3">
              <p className="text-sm font-bold text-amber-100">انتهى حد الاستخدام المجاني</p>
              <p className="mt-1 text-xs leading-5 text-amber-100/70">يتطلب إكمال الرد موافقتك على استخدام الرصيد الإضافي.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-bold text-slate-950" onClick={async () => {
                  const before = useChat.getState().messages.length;
                  await continueWithExtraUsage();
                  const state = useChat.getState();
                  if (state.error) { setError(state.error); setPhase('error'); return; }
                  const reply = [...state.messages.slice(before)].reverse().find(item => item.role === 'assistant');
                  if (!reply) { setError('لم يصل رد من دليل بعد الموافقة.'); setPhase('error'); return; }
                  setError(null);
                  if (speakerMutedRef.current) {
                    if (micMutedRef.current) setPhase('paused');
                    else startListeningRef.current();
                    return;
                  }
                  setPhase('speaking');
                  speak(reply.content, {
                    onEnd: () => { if (!activeRef.current) return; if (micMutedRef.current) setPhase('paused'); else startListeningRef.current(); },
                    onError: message => { if (activeRef.current) { setError(message); setPhase('error'); } },
                  }, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft', rate: settings.voiceRate ?? 1 });
                }}>الموافقة والمتابعة</button>
                <button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white" onClick={() => { cancelExtraUsage(); setError(null); startListeningRef.current(); }}>إلغاء</button>
              </div>
            </div>
          )}
          {error && <div role="alert" className="mb-3 rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2.5 text-center text-xs leading-6 text-red-100">{error}</div>}
          {active && phase === 'error' && !micMuted && <button type="button" onClick={() => startListeningRef.current()} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200/25 bg-sky-300/10 px-4 py-2.5 text-sm font-bold text-sky-100"><Mic size={16} /> إعادة الاستماع</button>}
          {active && phase === 'speaking' && !speakerMuted && <button type="button" onClick={interrupt} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-200/25 bg-cyan-300/10 px-4 py-2.5 text-sm font-bold text-cyan-100"><Mic size={16} /> قاطع دليل وتحدث</button>}
          <div className="flex items-center justify-center gap-4">
            <button type="button" onClick={toggleMic} disabled={!active} aria-label={micMuted ? 'تشغيل الميكروفون' : 'كتم الميكروفون'} className={'flex min-w-[66px] flex-col items-center gap-1.5 text-[10px] disabled:opacity-35 ' + (micMuted ? 'text-rose-200' : 'text-sky-100/65')}><span className={'grid h-12 w-12 place-items-center rounded-full border ' + (micMuted ? 'border-rose-200/30 bg-rose-400/15' : 'border-white/10 bg-white/[0.06]')}>{micMuted ? <MicOff size={19} /> : <Mic size={19} />}</span>{micMuted ? 'الميكروفون مكتوم' : 'الميكروفون'}</button>
            <button
              type="button"
              onClick={() => active ? stopCall() : void startCall()}
              aria-label={active ? 'إنهاء المكالمة' : 'بدء المكالمة'}
              className={'flex h-[56px] min-w-[120px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-extrabold text-white shadow-[0_12px_34px_rgba(0,0,0,.34)] transition duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-200/40 ' + (active
                ? 'border-rose-200/40 bg-gradient-to-b from-rose-500 to-rose-700 shadow-[0_10px_30px_rgba(244,63,94,.3)]'
                : 'border-sky-200/35 bg-gradient-to-b from-sky-500 to-blue-700 shadow-[0_10px_30px_rgba(14,165,233,.28)]')}
            >
              {active ? <PhoneOff size={21} strokeWidth={2.5} /> : <Phone size={21} strokeWidth={2.5} />}
              <span>{active ? 'إنهاء المكالمة' : 'بدء المكالمة'}</span>
            </button>
            <button type="button" onClick={toggleSpeaker} disabled={!active} aria-label={speakerMuted ? 'تشغيل صوت دليل' : 'كتم صوت دليل'} className={'flex min-w-[66px] flex-col items-center gap-1.5 text-[10px] disabled:opacity-35 ' + (speakerMuted ? 'text-rose-200' : 'text-sky-100/65')}><span className={'grid h-12 w-12 place-items-center rounded-full border ' + (speakerMuted ? 'border-rose-200/30 bg-rose-400/15' : 'border-white/10 bg-white/[0.06]')}>{speakerMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}</span>{speakerMuted ? 'الصوت مكتوم' : 'صوت دليل'}</button>
          </div>
          <p className="mt-3 text-center text-[10px] leading-5 text-sky-100/35">تستخدم المكالمة ميكروفون جهازك واتصال الإنترنت. يمكنك إنهاؤها في أي وقت.</p>
        </footer>
      </section>
    </div>
  );
}
