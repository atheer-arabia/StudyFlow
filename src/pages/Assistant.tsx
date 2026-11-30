import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bot, Copy, FileText, Loader2, Mic, Paperclip, Phone, RefreshCw, Send, Square, Trash2, Volume2, X } from 'lucide-react';
import { useChat, type ChatStyle } from '../lib/chatStore';
import { PageTitle } from '../components/ui';
import Advisor from '../components/Advisor';
import { useApp } from '../store';
import { buildLearnerProfile, contextFrom } from '../lib/advisor';
import { canListen, canSpeak, listen, prepareVoice, speak, stopSpeaking } from '../lib/voice';
import { toDateKey } from '../lib/utils';
import { ACCEPT, extractFileText, extractImageData } from '../lib/fileText';

const SUGGESTIONS = [
  'اشرح لي فكرة الاشتقاق ببساطة مع مثال',
  'لخّص لي أسباب الحرب العالمية الأولى',
  'كيف أحلل نصاً أدبياً في مادة العربية؟',
  'كيف أنظّم جدول مراجعة قبل الامتحان بشهر؟',
];

const FILE_SUGGESTIONS = [
  'لخّص لي هذا الملف في نقاط',
  'اصنع لي 5 أسئلة اختيار من متعدد من هذا الملف',
  'اشرح لي أهم الأفكار فيه ببساطة',
];

export default function Assistant({ onCallOpen }: { onCallOpen: () => void }) {
  const { messages, attachment, loading, error, extraUsagePending, continueWithExtraUsage, cancelExtraUsage, send, retryLast, setAttachment, clear, useProfile, setUseProfile, subject, setSubject, style, setStyle, webSearchEnabled, setWebSearchEnabled, regenerate } = useChat();
  const [copied, setCopied] = useState<number | null>(null);
  const app = useApp();
  const profile = useMemo(() => buildLearnerProfile(contextFrom(app, toDateKey())), [app]);
  const [listening, setListening] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const handsFreeDraftRef = useRef('');
  const lastHandsFreeSpokenRef = useRef(-1);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopListenRef = useRef<(() => void) | null>(null);
  const [text, setText] = useState('');
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const voicePreparingRef = useRef(false);
  const sourceRoute = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('from');
  const pageNames: Record<string, string> = {
    home: 'الرئيسية', today: 'يومي الدراسي', plan: 'الخطة', timer: 'مؤقت التركيز',
    bac: 'البكالوريا', more: 'كل الميزات', library: 'مكتبة الكتب', mindmap: 'الخرائط الذهنية',
    review: 'المراجعة الذكية', cards: 'البطاقات التعليمية', exams: 'الامتحانات',
    quiz: 'بنك الأسئلة', simulator: 'محاكي الامتحان', calc: 'حاسبة العلامات',
    stats: 'الإحصاءات', mastery: 'خريطة إتقان الدروس', reports: 'التقارير', achievements: 'الإنجازات',
    scanner: 'الماسح التعليمي الذكي', 'listen-lessons': 'الاستماع إلى الدروس', 'university-guide': 'المرشد الجامعي السوري',
    settings: 'الإعدادات', curriculum: 'خطة إنهاء المنهاج',
  };
  const sourcePage = sourceRoute ? pageNames[sourceRoute] : undefined;
  const contextualSend = (message: string) => send(sourcePage
    ? `سياق الصفحة الحالية: أنا أستخدم صفحة «${sourcePage}» في منصة مسار MASAR. اجعل مساعدتك مرتبطة بهذه الصفحة وأزرارها ووظيفتها، ولا تفترض بيانات غير ظاهرة.

سؤالي: ${message}`
    : message);

  useEffect(() => {
    void useChat.getState().load();
    try {
      const prefill = localStorage.getItem('masar-assistant-prefill');
      if (prefill) {
        setText(prefill);
        localStorage.removeItem('masar-assistant-prefill');
      }
    } catch { /* التخزين المحلي غير متاح؛ يمكن لصق النص يدويًا. */ }
  }, []);

  // نوقف القراءة والاستماع عند مغادرة الصفحة
  useEffect(
    () => () => {
      stopSpeaking();
      handsFreeRef.current = false;
      stopListenRef.current?.();
    },
    [],
  );

  const copy = async (i: number, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(i);
      window.setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
    } catch {
      /* النسخ غير متاح في هذا المتصفح */
    }
  };

  const startHandsFreeListening = () => {
    if (!handsFreeRef.current) return;
    handsFreeDraftRef.current = '';
    setListening(true);
    stopListenRef.current = listen({
      onText: (spoken) => { handsFreeDraftRef.current = spoken; },
      onEnd: () => {
        setListening(false);
        const spoken = handsFreeDraftRef.current.trim();
        handsFreeDraftRef.current = '';
        if (spoken && handsFreeRef.current) void contextualSend(spoken);
        else if (handsFreeRef.current) window.setTimeout(() => startHandsFreeListening(), 450);
      },
      onError: (message) => {
        setVoiceError(message);
        handsFreeRef.current = false;
        setHandsFree(false);
        setListening(false);
      },
    });
  };

  const toggleHandsFree = () => {
    if (handsFreeRef.current) {
      handsFreeRef.current = false;
      setHandsFree(false);
      setListening(false);
      stopListenRef.current?.();
      stopListenRef.current = null;
      return;
    }
    setVoiceError(null);
    handsFreeRef.current = true;
    lastHandsFreeSpokenRef.current = messages.length - 1;
    setHandsFree(true);
    startHandsFreeListening();
  };

  const toggleMic = async () => {
    if (listening) {
      stopListenRef.current?.();
      stopListenRef.current = null;
      setListening(false);
      return;
    }
    if (voicePreparingRef.current) return;
    voicePreparingRef.current = true;
    setVoiceError(null);
    try {
      // Android requires the native speech service and runtime permission before start().
      await prepareVoice();
      setListening(true);
      stopListenRef.current = listen({
        onText: (t) => setText(t),
        onEnd: () => {
          stopListenRef.current = null;
          setListening(false);
        },
        onError: (m) => {
          setVoiceError(m);
          setListening(false);
        },
      });
    } catch (cause) {
      setListening(false);
      setVoiceError(cause instanceof Error ? cause.message : 'تعذّر تهيئة التعرف الصوتي. تحقق من إذن الميكروفون وخدمة التعرف على الكلام في Android.');
    } finally {
      voicePreparingRef.current = false;
    }
  };

  const toggleSpeak = (i: number, content: string) => {
    if (speakingIdx === i) {
      stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setVoiceError(null);
    setSpeakingIdx(i);
    speak(content, {
      onEnd: () => setSpeakingIdx(null),
      onError: (m) => {
        setVoiceError(m);
        setSpeakingIdx(null);
      },
    }, { gender: app.settings.voiceGender ?? 'any', style: app.settings.voiceStyle ?? 'soft', rate: app.settings.voiceRate ?? 1 });
  };

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError(null);
    setReading(true);
    try {
      if (file.type.startsWith('image/')) {
        const image = await extractImageData(file);
        setAttachment(image);
      } else {
        const r = await extractFileText(file);
        setAttachment({ name: r.name, text: r.text, truncated: r.truncated });
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'تعذّرت قراءة الملف');
    } finally {
      setReading(false);
    }
  };

  useEffect(() => {
    const index = messages.length - 1;
    const latest = messages[index];
    if (!handsFree || loading || !latest || latest.role !== 'assistant' || index <= lastHandsFreeSpokenRef.current) return;
    lastHandsFreeSpokenRef.current = index;
    speak(latest.content, {
      onEnd: () => { if (handsFreeRef.current) startHandsFreeListening(); },
      onError: (message) => {
        setVoiceError(message);
        handsFreeRef.current = false;
        setHandsFree(false);
      },
    }, { gender: app.settings.voiceGender ?? 'any', style: app.settings.voiceStyle ?? 'soft', rate: app.settings.voiceRate ?? 1 });
  }, [messages, handsFree, loading, app.settings.voiceGender, app.settings.voiceStyle, app.settings.voiceRate]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading, error]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || loading) return;
    setText('');
    void contextualSend(t);
  };

  return (
    <div className="dalil-assistant mx-auto flex max-w-2xl flex-col">
      <PageTitle
        title="دليل"
        subtitle="خطة مراجعة تلقائية، وأسئلة عن دروسك"
        action={
          messages.length > 0 ? (
            <button type="button" className="btn btn-ghost !py-1.5" onClick={clear} aria-label="مسح المحادثة">
              <Trash2 size={15} /> مسح
            </button>
          ) : undefined
        }
      />

      {sourcePage && <div className="mb-3 rounded-xl border border-accent/25 bg-accent/5 px-3 py-2 text-xs text-muted">سياق المساعدة: فتحت دليل من صفحة <strong className="text-main">{sourcePage}</strong>، لذلك ستكون الإجابات مرتبطة بها.</div>}

      <Advisor />

      <h2 className="mb-1 font-bold">اسأل عن دروسك</h2>
      <p className="mb-3 text-xs text-muted">
        تحتاج هذه الميزة إلى اتصال بالإنترنت.
      </p>

      <details className="card mb-3 !p-3 text-sm">
        <summary className="cursor-pointer font-medium">ما يعرفه المعلّم عن مستواك</summary>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {profile || 'لا توجد بيانات كافية بعد. كلما حللت أسئلة وأضفت امتحاناتك، تحسّن تخصيص الشرح.'}
        </p>
        <label className="mt-3 flex items-center justify-between gap-3 text-xs">
          <span>استخدامه لتخصيص الشرح (يُرسل نص مختصر دون اسمك)</span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[rgb(var(--accent))]"
            checked={useProfile}
            onChange={(e) => setUseProfile(e.target.checked)}
          />
        </label>
      </details>

      <div className="mb-3 space-y-2">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="مادة السؤال">
          <button type="button" aria-pressed={subject === null} className={`chip shrink-0 ${subject === null ? '!border-accent !text-accent' : ''}`} onClick={() => setSubject(null)}>
            كل المواد
          </button>
          {app.subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={subject === s.name}
              className={`chip shrink-0 ${subject === s.name ? '!border-accent !text-accent' : ''}`}
              onClick={() => setSubject(subject === s.name ? null : s.name)}
            >
              {s.name}
            </button>
          ))}
        </div>
        <select className="input" aria-label="أسلوب الرد" value={style} onChange={(e) => setStyle(e.target.value as ChatStyle)}>
          <option value="normal">أسلوب الرد: عادي</option>
          <option value="explain">اشرح ببساطة مع مثال</option>
          <option value="steps">حل خطوة بخطوة</option>
          <option value="summary">لخّص في نقاط</option>
          <option value="coach">درّبني بأسئلة موجِّهة</option>
          <option value="diagnose">شخّص نقطة ضعفي أولاً</option>
          <option value="exam_coach">مدرّب الامتحان</option>
          <option value="mastery">مسار الإتقان التفاعلي</option>
          <option value="problem_solver">مساعد حل المسائل خطوة بخطوة</option>
          <option value="voice_teacher">المدرّس الصوتي</option>
        </select>
        {style === 'mastery' && <p className="rounded-xl border border-accent/20 bg-accent/5 px-3 py-2 text-xs leading-6 text-muted">سيعمل دليل معك بهدف واحد في كل مرة: تشخيص سريع، شرح متدرّج، تدريب، ثم تحقق من الإتقان قبل الانتقال.</p>}
        {style === 'problem_solver' && <p className="rounded-xl border border-accent/20 bg-accent/5 px-3 py-2 text-xs leading-6 text-muted">حلّ منظم: تحديد المعطيات والمطلوب، اختيار القانون، التعويض والحساب بالوحدات، ثم التحقق من النتيجة. اكتب المسألة كاملة وحدد المادة، وإذا أردت تلميحاً دون الحل الكامل فاذكر ذلك.</p>}
      </div>

      <label className="card mb-3 flex items-start gap-3 !p-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]"
          checked={webSearchEnabled}
          onChange={(e) => setWebSearchEnabled(e.target.checked)}
        />
        <span className="min-w-0">
          <span className="block font-medium">السماح لدليل بالبحث على الإنترنت عند الحاجة</span>
          <span className="mt-1 block text-xs leading-5 text-muted">بحث اختياري بموافقتك ويبقى مفعّلاً حتى توقفه. قد تصل كلفته إلى 0.002 دولار لكل سؤال بحث (عمليتا بحث كحد أقصى)، إضافة إلى أي تكلفة نموذج إن وجدت. لا يُفعّل تلقائياً.</span>
        </span>
      </label>

      <div className="card mb-3 min-h-[40vh] space-y-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-3 py-4 text-center">
            <Bot className="mx-auto text-accent" size={36} />
            <p className="text-sm text-muted">
              {attachment ? (attachment.imageDataUrl ? 'تم إرفاق الصورة. اسأل دليل عمّا يظهر فيها:' : 'تم إرفاق الملف. اسأل عنه أو اختر مما يلي:') : 'مرحباً! أنا دليل، مساعدك الدراسي. جرّب أحد هذه الأسئلة:'}
            </p>
            <div className="flex flex-col gap-2">
              {(attachment ? (attachment.imageDataUrl ? ['اشرح لي ما يظهر في هذه الصورة', 'استخرج النصوص والمعادلات منها', 'حلّ السؤال الموجود في الصورة'] : FILE_SUGGESTIONS) : SUGGESTIONS).map((s) => (
                <button key={s} type="button" className="btn btn-ghost !justify-start text-start" onClick={() => void contextualSend(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}>
            <div
              className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-gradient-to-l from-accent to-accent2 text-onaccent'
                  : 'border border-line bg-base/60'
              }`}
            >
              {m.content}
              {m.role === 'assistant' && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line/50 pt-2 text-xs text-muted">
                  <button type="button" className="flex items-center gap-1 hover:text-main" onClick={() => void copy(i, m.content)}>
                    <Copy size={13} /> {copied === i ? 'تم النسخ' : 'نسخ'}
                  </button>
                  {i === messages.length - 1 && !loading && (
                    <button type="button" className="flex items-center gap-1 hover:text-main" onClick={regenerate}>
                      <RefreshCw size={13} /> أعد الإجابة
                    </button>
                  )}
                </div>
              )}
              {m.role === 'assistant' && canSpeak() && (
                <button
                  type="button"
                  className="mt-2 flex items-center gap-1 text-xs text-muted hover:text-main"
                  aria-label={speakingIdx === i ? 'إيقاف القراءة' : 'قراءة الرد بصوت عالٍ'}
                  onClick={() => toggleSpeak(i, m.content)}
                >
                  {speakingIdx === i ? <Square size={13} /> : <Volume2 size={14} />}
                  {speakingIdx === i ? 'إيقاف' : 'استمع'}
                </button>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-end">
            <div className="rounded-2xl border border-line bg-base/60 px-4 py-2.5 text-sm text-muted" role="status">
              يكتب…
            </div>
          </div>
        )}
        {error && (
          <div className="space-y-2 rounded-xl border border-bad/40 bg-bad/10 px-3 py-2">
            <p role="alert" className="text-sm text-bad">{error}</p>
            {!loading && messages[messages.length - 1]?.role === 'user' && (
              <button type="button" className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={retryLast}>
                <RefreshCw size={14} /> إعادة المحاولة دون إعادة كتابة السؤال
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {extraUsagePending && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="dalil-extra-title" className="w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-2xl">
            <div className="mb-3 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><Bot size={22} /></span>
              <h2 id="dalil-extra-title" className="text-lg font-bold">استمرار استخدام دليل</h2>
            </div>
            <p className="text-sm leading-7 text-muted">انتهى رصيدك المجاني الحالي. هل توافق على تفعيل الاستخدام الإضافي لمتابعة العمل مع دليل؟</p>
            <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-6">قد تترتب تكلفة إضافية على هذا الخيار. لن يتم تفعيله دون موافقتك.</p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" className="btn btn-primary" onClick={() => void continueWithExtraUsage()}>نعم، أوافق</button>
              <button type="button" className="btn btn-ghost border border-line" onClick={cancelExtraUsage}>لا، سأنتظر</button>
            </div>
          </section>
        </div>
      )}

      <div className="sticky bottom-20 space-y-2 md:bottom-4">
        {voiceError && (
          <p role="alert" className="card !p-2.5 text-sm text-bad">
            {voiceError}
          </p>
        )}
        {(attachment || reading || fileError) && (
          <div className="card !p-2.5 text-sm">
            {reading && (
              <p className="flex items-center gap-2 text-muted" role="status">
                <Loader2 size={16} className="animate-spin" /> جارٍ قراءة الملف…
              </p>
            )}
            {fileError && (
              <p role="alert" className="text-bad">
                {fileError}
              </p>
            )}
            {attachment && !reading && (
              <div className="flex items-center gap-2">
                {attachment.imageDataUrl ? <Bot size={18} className="shrink-0 text-accent" /> : <FileText size={18} className="shrink-0 text-accent" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{attachment.name}</p>
                  <p className="text-[11px] text-muted">
                    {attachment.imageDataUrl
                      ? 'صورة مضغوطة محلياً للتحليل البصري.'
                      : attachment.truncated
                        ? 'الملف طويل: يقرأ المساعد الجزء الأول منه فقط.'
                        : 'يقرأ المساعد الملف كاملاً.'}{' '}
                    {attachment.imageDataUrl ? 'ستُرسل الصورة إلى مزوّد الرؤية بعد إرسال سؤالك.' : 'محتواه يُرسل إلى خدمة الذكاء الاصطناعي.'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="إزالة الملف"
                  className="rounded-lg p-2 text-muted hover:text-bad"
                  onClick={() => setAttachment(null)}
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        )}
      <form onSubmit={submit} className="flex gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => void pickFile(e)}
        />
        <button
          type="button"
          className="btn btn-ghost shrink-0 !px-3"
          aria-label="إرفاق ملف أو صورة"
          title="إرفاق ملف أو صورة"
          disabled={reading || loading}
          onClick={() => fileRef.current?.click()}
        >
          <Paperclip size={18} />
        </button>
        {canListen() && (
          <button
            type="button"
            className={`btn shrink-0 !px-3 ${handsFree ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={handsFree}
            aria-label={handsFree ? 'إيقاف المحادثة الصوتية المستمرة' : 'بدء المحادثة الصوتية المستمرة'}
            title={handsFree ? 'إيقاف المحادثة المستمرة' : 'محادثة صوتية دون ضغط متكرر'}
            disabled={loading}
            onClick={toggleHandsFree}
          >
            <Phone size={18} />
          </button>
        )}
        {canListen() && (
          <button
            type="button"
            className={`btn shrink-0 !px-3 ${listening ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={listening}
            aria-label={listening ? 'إيقاف الإملاء الصوتي' : 'إملاء السؤال بصوتك'}
            title={listening ? 'إيقاف الإملاء' : 'إملاء السؤال بصوتك'}
            disabled={loading}
            onClick={toggleMic}
          >
            {listening ? <Square size={18} /> : <Mic size={18} />}
          </button>
        )}
        <input
          className="input"
          placeholder="اكتب سؤالك…"
          aria-label="رسالتك"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={!text.trim() || loading} aria-label="إرسال">
          <Send size={18} className="rotate-180" />
        </button>
      </form>
      </div>
      <p className="mt-2 text-center text-[11px] text-muted">
        يقبل PDF وWord وExcel وTXT وCSV وصور JPG وPNG وWebP. تُحلّل الصور بصرياً عند توفر مزوّد الرؤية. قد يخطئ المساعد، فتحقق من المعلومات المهمة.
      </p>
    </div>
  );
}
