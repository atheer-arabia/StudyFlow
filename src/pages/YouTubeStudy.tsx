import { useEffect, useMemo, useRef, useState } from 'react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { Download, ExternalLink, Youtube, Compass, MessageCircle, Mic, MicOff, Send, Loader2 } from 'lucide-react';
import { PageTitle } from '../components/ui';
import { askVideo, requestQuiz } from '../lib/chatStore';
import { parseGeneratedQuiz, type ExportedQuestion } from '../lib/questionsIO';
import { listen } from '../lib/voice';
import { NativeAudioCapture } from '@vayora/native-audio-capture';
import { db } from '../db';

function youtubeId(value: string): string | null {
  try {
    const url = new URL(value.trim().startsWith('http') ? value.trim() : `https://${value.trim()}`);
    const host = url.hostname.toLowerCase().replace(/^www\\./, '');
    if (!['youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    const id = host === 'youtu.be'
      ? parts[0]
      : url.searchParams.get('v') || (['embed', 'shorts', 'live'].includes(parts[0] ?? '') ? parts[1] : null);
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export default function YouTubeStudy() {
  const [url, setUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [transcript, setTranscript] = useState('');
  const [liveText, setLiveText] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [quickQuiz, setQuickQuiz] = useState<ExportedQuestion[]>([]);
  const [quickAnswers, setQuickAnswers] = useState<Record<number, number>>({});
  const activeRef = useRef(false);
  const stopRef = useRef<(() => void) | null>(null);
  const draftRef = useRef('');
  const nativeCaptureRef = useRef(false);
  const nativeListenersRef = useRef<Array<{ remove: () => Promise<void> }>>([]);

  const videoId = useMemo(() => youtubeId(url), [url]);
  const videoUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : '';

  useEffect(() => {
    if (!videoId) return;
    let active = true;
    void db.videoStudy.get(videoId).then(cached => {
      if (!active || !cached) return;
      setTranscript(cached.transcript);
      setAnswer(cached.summary);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [videoId]);

  useEffect(() => {
    if (!videoId || transcript.trim().length < 20) return;
    const timer = window.setTimeout(() => {
      void db.videoStudy.get(videoId).then(cached => db.videoStudy.put({
        videoId,
        transcript,
        summary: cached?.summary ?? answer,
        updatedAt: Date.now(),
      })).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [videoId, transcript]);

  useEffect(() => {
    if (!videoId || !answer.trim()) return;
    void db.videoStudy.get(videoId).then(cached => db.videoStudy.put({
      videoId,
      transcript: cached?.transcript ?? transcript,
      summary: answer,
      updatedAt: Date.now(),
    })).catch(() => undefined);
  }, [videoId, answer]);

  useEffect(() => () => {
    activeRef.current = false;
    stopRef.current?.();
    if (nativeCaptureRef.current) void NativeAudioCapture.stop();
    nativeListenersRef.current.forEach(listener => void listener.remove());
  }, []);

  const openYouTube = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url: 'https://m.youtube.com', presentationStyle: 'fullscreen', toolbarColor: '#10233D' });
      } else {
        const opened = window.open('https://m.youtube.com', '_blank', 'noopener,noreferrer');
        if (!opened) window.location.assign('https://m.youtube.com');
      }
    } catch {
      window.location.assign('https://m.youtube.com');
    }
  };

  const stopCapture = () => {
    activeRef.current = false;
    if (nativeCaptureRef.current) {
      nativeCaptureRef.current = false;
      setCapturing(false);
      void NativeAudioCapture.stop();
      nativeListenersRef.current.forEach(listener => void listener.remove());
      nativeListenersRef.current = [];
      return;
    }
    setCapturing(false);
    stopRef.current?.();
    stopRef.current = null;
    if (draftRef.current.trim()) {
      setTranscript(current => [current, draftRef.current.trim()].filter(Boolean).join(' ').slice(0, 8000));
      draftRef.current = '';
      setLiveText('');
    }
  };

  const startCapture = async () => {
    if (!videoId) {
      setError('أدخل رابط فيديو صالحاً أولاً.');
      return;
    }
    setError('');
    setAnswer('');
    setTranscript('');
    setLiveText('');

    if (Capacitor.getPlatform() === 'android') {
      try {
        const transcriptListener = await NativeAudioCapture.addListener('transcript', event => {
          if (!activeRef.current) return;
          setLiveText(event.text);
          if (event.final && event.text.trim()) {
            setTranscript(current => [current, event.text.trim()].filter(Boolean).join(' ').slice(0, 8000));
            setLiveText('');
          }
        });
        const errorListener = await NativeAudioCapture.addListener('captureError', event => {
          setError(event.message);
          activeRef.current = false;
          nativeCaptureRef.current = false;
          setCapturing(false);
          void NativeAudioCapture.stop();
          nativeListenersRef.current.forEach(listener => void listener.remove());
          nativeListenersRef.current = [];
        });
        nativeListenersRef.current = [transcriptListener, errorListener];
        activeRef.current = true;
        await NativeAudioCapture.start();
        // A native capture error can arrive before start() resolves; do not
        // overwrite that stopped/error state with a false active state.
        if (activeRef.current) {
          nativeCaptureRef.current = true;
          setCapturing(true);
        }
        return;
      } catch (captureError) {
        nativeListenersRef.current.forEach(listener => void listener.remove());
        nativeListenersRef.current = [];
        nativeCaptureRef.current = false;
        activeRef.current = false;
        setCapturing(false);
        setError(captureError instanceof Error ? captureError.message : 'تعذّر تشغيل التقاط صوت الجهاز.');
        return;
      }
    }

    activeRef.current = true;
    setCapturing(true);
    const listenAgain = () => {
      if (!activeRef.current) return;
      draftRef.current = '';
      stopRef.current = listen({
        lang: 'ar-SA',
        onText: text => {
          draftRef.current = text;
          setLiveText(text);
        },
        onError: message => {
          setError(message);
          activeRef.current = false;
          setCapturing(false);
        },
        onEnd: () => {
          if (draftRef.current.trim()) {
            const segment = draftRef.current.trim();
            setTranscript(current => [current, segment].filter(Boolean).join(' ').slice(0, 8000));
            draftRef.current = '';
            setLiveText('');
          }
          if (activeRef.current) window.setTimeout(listenAgain, 350);
          else setCapturing(false);
        },
      });
    };
    listenAgain();
  };

  const generateQuickQuiz = async () => {
    if (transcript.trim().length < 40 || quizBusy) return;
    setQuizBusy(true); setQuizError(''); setQuickQuiz([]); setQuickAnswers({});
    try {
      const raw = await requestQuiz({
        topic: 'اختبار استيعاب قصير من تفريغ هذا الدرس',
        count: 3,
        source: { name: `تفريغ فيديو ${videoId ?? ''}`, text: transcript },
      });
      const parsed = parseGeneratedQuiz(raw, 'محتوى الفيديو').slice(0, 3);
      setQuickQuiz(parsed);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'تعذّر إنشاء الاختبار السريع.');
    } finally { setQuizBusy(false); }
  };

  const submitQuestion = async () => {
    if (!question.trim() || transcript.trim().length < 20 || busy) return;
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const result = await askVideo({ question: question.trim(), title: `تفريغ صوت فيديو YouTube ${videoId ?? ''}`, transcript });
      setAnswer(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحليل الصوت الملتقط.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageTitle title="YouTube داخل MASAR" subtitle="تصفّح YouTube وابحث عن الدروس وشاهدها من داخل تجربة MASAR." />

      <section className="card space-y-3">
        <div className="flex items-center gap-2">
          <Youtube size={22} className="text-rose-500" />
          <h2 className="font-bold">تصفّح YouTube من داخل MASAR</h2>
        </div>
        <p className="text-sm leading-6 text-muted">
          افتح واجهة YouTube لتبحث عن الفيديوهات وتتصفحها وتشاهدها. في تطبيق Android تُفتح نافذة تصفح مدمجة؛ أما نسخة الويب فقد تفتح YouTube في تبويب جديد بسبب قيود المتصفح.
        </p>
        <button type="button" className="btn btn-primary w-full" onClick={() => void openYouTube()}>
          <Compass size={17} /> فتح YouTube
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">مشاهدة فيديو داخل MASAR</h2>
        <label className="label" htmlFor="youtube-url">رابط الفيديو</label>
        <input id="youtube-url" className="input" type="url" dir="ltr" inputMode="url"
          placeholder="https://www.youtube.com/watch?v=..." value={url}
          onChange={event => { setUrl(event.target.value); setTranscript(''); setAnswer(''); setError(''); }} />
        {videoId ? (
          <>
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                title="مشغل فيديو YouTube"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="btn btn-ghost" href={videoUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> فتح على YouTube
              </a>
              <a className="btn btn-ghost" href={videoUrl} target="_blank" rel="noreferrer">
                <Download size={16} /> خيارات التنزيل الرسمية
              </a>
            </div>
            <p className="text-xs leading-5 text-muted">
              التنزيل متاح فقط عبر خيارات YouTube الرسمية عندما يسمح الفيديو والمنطقة والحساب بذلك. لا يتيح MASAR تنزيل ملفات الفيديو من خوادم YouTube.
            </p>
          </>
        ) : url.trim() ? (
          <p className="text-xs text-bad">الرابط غير صالح. استخدم رابط فيديو عادي أو Shorts أو youtu.be.</p>
        ) : (
          <p className="text-xs text-muted">أدخل رابط فيديو عادي أو Shorts أو youtu.be لعرضه هنا.</p>
        )}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center gap-2">
          <MessageCircle size={19} className="text-accent" />
          <h2 className="font-bold">اسأل DALIL عن الفيديو</h2>
        </div>
        <p className="text-sm leading-6 text-muted">
          شغّل الفيديو ثم ابدأ الالتقاط. على Android يلتقط MASAR صوت تشغيل الوسائط المسموح به من النظام ويحوّله محلياً إلى نص باستخدام Whisper المضمّن داخل التطبيق، دون استخدام الميكروفون بديلاً. نسخة الويب تحتفظ بالتقاط الميكروفون.
        </p>
        <div className="flex flex-wrap gap-2">
          {!capturing ? (
            <button type="button" className="btn btn-primary flex-1" onClick={startCapture} disabled={!videoId}>
              <Mic size={17} /> {Capacitor.getPlatform() === "android" ? "ابدأ التقاط صوت الجهاز" : "ابدأ التقاط صوت الفيديو"}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost flex-1" onClick={stopCapture}>
              <MicOff size={17} /> إيقاف الالتقاط
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => { setTranscript(''); setLiveText(''); setAnswer(''); setError(''); }}>
            مسح النص
          </button>
        </div>
        {Capacitor.getPlatform() === "android" && <p className="text-xs leading-5 text-muted">يعالج Whisper الصوت محلياً على الجهاز. يتطلب الالتقاط موافقة Android، وقد تمنع بعض التطبيقات أو الفيديوهات التقاط صوتها وفق سياسة النظام.</p>}
        {Capacitor.getPlatform() === "ios" && <p className="text-xs leading-5 text-muted">على iPhone يستخدم مسار التعرف على الكلام والميكروفون بعد منح الإذن؛ لا يتوفر التقاط صوت تشغيل التطبيقات مثل Android.</p>}
        {capturing && !Capacitor.isNativePlatform() && <p className="text-xs text-muted">نسخة الويب تستخدم الميكروفون للتعرّف على الكلام.</p>}
        {liveText && <div className="rounded-lg bg-surface-secondary p-3 text-sm"><span className="font-semibold">يلتقط الآن: </span>{liveText}</div>}
        <div className="rounded-lg border border-subtle p-3 space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">النص الملتقط تلقائياً</span>
            <span className="text-muted">{transcript.length}/8000</span>
          </div>
          <p className="text-sm leading-6 whitespace-pre-wrap text-muted">{transcript || 'لم يُلتقط أي كلام بعد.'}</p>
        </div>
        <div className="rounded-xl border border-accent2/30 bg-accent2/5 p-3 space-y-3">
          <div className="flex items-center gap-2"><MessageCircle size={17} className="text-accent" /><h3 className="font-bold">اختبار استيعاب سريع</h3></div>
          <p className="text-xs leading-5 text-muted">أنشئ ثلاثة أسئلة قصيرة من التفريغ الحالي، ثم اختر إجابتك وشاهد التفسير.</p>
          <button type="button" className="btn btn-ghost w-full" onClick={() => void generateQuickQuiz()} disabled={quizBusy || transcript.trim().length < 40 || capturing}>
            {quizBusy ? <><Loader2 size={16} className="animate-spin" /> جارٍ إعداد الأسئلة...</> : 'إنشاء اختبار من التفريغ'}
          </button>
          {quizError && <p role="alert" className="text-sm text-bad">{quizError}</p>}
          {quickQuiz.map((item, index) => {
            const selected = quickAnswers[index];
            return <article key={index} className="rounded-lg border border-line bg-card p-3 space-y-2">
              <p className="text-sm font-semibold">{index + 1}. {item.text}</p>
              <div className="grid gap-2">
                {item.options.map((option, optionIndex) => {
                  const answered = selected !== undefined;
                  const correct = optionIndex === item.answerIndex;
                  const chosen = selected === optionIndex;
                  return <button key={optionIndex} type="button" disabled={answered} onClick={() => setQuickAnswers((current) => ({ ...current, [index]: optionIndex }))} className={`rounded-lg border px-3 py-2 text-right text-sm ${answered && correct ? 'border-ok bg-ok/10' : chosen ? 'border-bad bg-bad/10' : 'border-line bg-base/40'}`}>
                    {option}
                  </button>;
                })}
              </div>
              {selected !== undefined && <p className="text-xs leading-5 text-muted">{selected === item.answerIndex ? 'إجابة صحيحة. ' : 'الإجابة الصحيحة: ' + item.options[item.answerIndex] + '. '}{item.explanation}</p>}
            </article>;
          })}
          {quickQuiz.length > 0 && Object.keys(quickAnswers).length === quickQuiz.length && <p className="text-sm font-bold">نتيجتك: {quickQuiz.filter((item, index) => quickAnswers[index] === item.answerIndex).length} من {quickQuiz.length}</p>}
        </div>
        <label className="label" htmlFor="dalil-video-question">سؤالك عن الفيديو</label>
        <input id="dalil-video-question" className="input" value={question}
          onChange={event => setQuestion(event.target.value)} maxLength={500}
          placeholder="مثلاً: لخّص الفكرة الرئيسية واشرحها..." />
        <button className="btn btn-primary w-full" type="button"
          onClick={() => void submitQuestion()}
          disabled={!videoId || transcript.trim().length < 20 || !question.trim() || busy || capturing}>
          {busy ? <><Loader2 size={17} className="animate-spin" /> جارٍ التحليل...</> : <><Send size={17} /> اسأل DALIL</>}
        </button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        {answer && <div className="rounded-xl border border-subtle p-4 space-y-2"><h3 className="font-bold">إجابة DALIL</h3><p className="text-sm leading-7 whitespace-pre-wrap">{answer}</p></div>}
        <p className="text-xs leading-5 text-muted">
          على Android تتم معالجة الصوت محلياً بمحرك Whisper المضمّن، ولا يعتمد تحويله إلى نص على خدمة تعرّف خارجية. قد يمنع Android التقاط صوت بعض التطبيقات أو الفيديوهات وفق سياسة الحماية. في نسخة الويب يبقى الالتقاط عبر الميكروفون وخدمة التعرّف المتاحة في المتصفح.
        </p>
      </section>
    </div>
  );
}
