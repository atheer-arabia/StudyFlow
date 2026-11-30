import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Clipboard, FileImage, FileText, LoaderCircle, ScanLine, Trash2 } from 'lucide-react';
import { PageTitle } from '../components/ui';
import { requestQuiz, useChat } from '../lib/chatStore';
import { useApp } from '../store';
import type { CardCategory } from '../db';

type ScanStatus = 'idle' | 'loading' | 'done' | 'error';
type OcrLogger = { status?: string; progress?: number };

const MAX_FILE_MB = 25;
const MAX_PDF_PAGES = 12;

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function isImage(file: File): boolean {
  return file.type.startsWith('image/');
}

export default function EducationalScanner() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const addCard = useApp((state) => state.addCard);
  const subjects = useApp((state) => state.subjects);

  const reset = () => {
    setStatus('idle');
    setProgress(0);
    setStage('');
    setText('');
    setFileName('');
    setError('');
  };

  const runOcr = async (source: Blob, onProgress: (value: number, label: string) => void) => {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('ara+eng', 1, {
      logger: (message: OcrLogger) => {
        const ratio = typeof message.progress === 'number' ? message.progress : 0;
        onProgress(Math.round(ratio * 100), message.status ?? 'جارٍ التعرف على النص');
      },
    });
    try {
      const result = await worker.recognize(source);
      return result.data.text.trim();
    } finally {
      await worker.terminate();
    }
  };

  const readPdf = async (file: File) => {
    const pdfjs = await import('pdfjs-dist');
    const { createWorker } = await import('tesseract.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const extracted: string[] = [];
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    let currentPage = 1;
    try {
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        currentPage = pageNumber;
        setStage('قراءة الصفحة ' + pageNumber + ' من ' + pageCount);
        setProgress(Math.round(((pageNumber - 1) / pageCount) * 100));
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const digitalText = content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\\s+/g, ' ').trim();
        if (digitalText.length >= 35) {
          extracted.push('— الصفحة ' + pageNumber + ' —\\n' + digitalText);
          continue;
        }
        const viewport = page.getViewport({ scale: 1.8 });
        const canvas = window.document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) throw new Error('تعذّر تجهيز الصفحة للتعرف الضوئي.');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: context, viewport }).promise;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذّر تحويل الصفحة إلى صورة.')), 'image/png');
        });
        canvas.width = 0;
        canvas.height = 0;
        worker ??= await createWorker('ara+eng', 1, {
          logger: (message: OcrLogger) => {
            const ratio = typeof message.progress === 'number' ? message.progress : 0;
            setProgress(Math.round(((currentPage - 1 + ratio) / pageCount) * 100));
            setStage('الصفحة ' + currentPage + ': ' + (message.status ?? 'جارٍ التعرف على النص'));
          },
        });
        const result = await worker.recognize(blob);
        extracted.push('— الصفحة ' + pageNumber + ' —\\n' + result.data.text.trim());
      }
      if (pdf.numPages > MAX_PDF_PAGES) extracted.push('\\n[تمت معالجة أول ' + MAX_PDF_PAGES + ' صفحات فقط من أصل ' + pdf.numPages + ' صفحة.]');
      return extracted.filter(Boolean).join('\\n\\n');
    } finally {
      try { await worker?.terminate(); } finally { await pdf.destroy(); }
    }
  };
  const processFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    reset();
    setFileName(file.name);
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setStatus('error');
      setError(`حجم الملف يتجاوز ${MAX_FILE_MB} ميغابايت.`);
      return;
    }
    if (!isPdf(file) && !isImage(file)) {
      setStatus('error');
      setError('اختر صورة واضحة أو ملف PDF.');
      return;
    }
    setStatus('loading');
    try {
      let result = '';
      if (isPdf(file)) {
        result = await readPdf(file);
      } else {
        result = await runOcr(file, (value, label) => {
          setProgress(value);
          setStage(label);
        });
      }
      setText(result);
      setProgress(100);
      setStage('اكتمل استخراج النص');
      setStatus('done');
      if (!result) setError('لم يُعثر على نص واضح. جرّب صورة أعلى دقة أو إضاءة أفضل.');
    } catch (cause) {
      setStatus('error');
      setError(cause instanceof Error ? cause.message : 'تعذّر قراءة الملف. تحقق من الاتصال وحاول مجددًا.');
    }
  };

  const chooseFile = () => {
    if (!inputRef.current) return;
    inputRef.current.accept = 'image/*,application/pdf,.pdf';
    inputRef.current.removeAttribute('capture');
    inputRef.current.click();
  };

  const capturePhoto = () => {
    if (!inputRef.current) return;
    inputRef.current.accept = 'image/*';
    inputRef.current.setAttribute('capture', 'environment');
    inputRef.current.click();
  };


  const sendToTutor = (intent: 'solve' | 'similar' | 'quiz' = 'solve') => {
    const source = text.trim();
    if (!source) return;
    const chat = useChat.getState();
    const tutorSource = source.slice(0, 8000);
    chat.setAttachment({ name: fileName || 'نص ممسوح ضوئياً', text: tutorSource, truncated: source.length > tutorSource.length });
    chat.setStyle('problem_solver');
    try {
      const instructions = {
        solve: 'حلّل المسألة أو السؤال التالي. حدّد المطلوب والمعطيات، ثم اشرح الحل خطوة بخطوة واذكر القانون وسبب استخدامه. لا تخمّن أي معلومة غير واضحة في النص المستخرج.',
        similar: 'أنشئ ثلاث مسائل تدريبية جديدة تقيس المهارة نفسها الموجودة في النص، بتدرج من السهل إلى الأصعب. لا تعرض الحل مباشرة؛ انتظر محاولتي ثم صحّحها خطوة بخطوة.',
        quiz: 'اختبر فهمي لهذا المحتوى. اطرح سؤالاً واحداً في كل مرة، وانتظر إجابتي، ثم صحّحها واشرح سبب صحة الإجابة أو خطئها قبل الانتقال للسؤال التالي.',
      };
      localStorage.setItem('masar-assistant-prefill', instructions[intent]);
      window.location.hash = '#/assistant?from=scanner';
    } catch {
      setError('تعذّر تمرير النص تلقائياً. انسخه ثم افتح دليل والصقه في المحادثة.');
    }
  };

  const createCardsFromScan = async () => {
    const source = text.trim();
    if (!source || actionBusy) return;
    setActionBusy(true);
    setError('');
    setActionNotice('');
    try {
      const chat = useChat.getState();
      const subject = subjects.find((item) => item.name === chat.subject);
      const raw = await requestQuiz({
        topic: 'أنشئ بطاقات مراجعة دقيقة من النص الممسوح فقط، مع التركيز على التعاريف والقوانين والأفكار الأساسية.',
        count: 8,
        ...(subject ? { subject: subject.name } : {}),
        mode: 'cards',
        source: { name: fileName || 'نص ممسوح ضوئياً', text: source.slice(0, 8000) },
      });
      const cleaned = raw.replace(/^\\uFEFF/, '').replace(/^\\s*`{3}(?:json)?\\s*/i, '').replace(/\\s*`{3}\\s*$/, '').trim();
      const parsed: unknown = JSON.parse(cleaned);
      if (!Array.isArray(parsed)) throw new Error('لم يُرجع دليل قائمة بطاقات صالحة.');
      const allowed: CardCategory[] = ['definition', 'date', 'term', 'rule'];
      const valid = parsed.slice(0, 8).filter((item): item is { front: string; back: string; category?: string } =>
        !!item && typeof item === 'object' &&
        typeof (item as { front?: unknown }).front === 'string' &&
        typeof (item as { back?: unknown }).back === 'string' &&
        !!(item as { front: string }).front.trim() &&
        !!(item as { back: string }).back.trim());
      if (!valid.length) throw new Error('لم أجد بطاقات مكتملة في النص. جرّب صورة أوضح أو نصاً أطول.');
      for (const item of valid) {
        const category = allowed.includes(item.category as CardCategory) ? item.category as CardCategory : 'definition';
        await addCard({ subjectId: subject?.id ?? null, category, front: item.front.trim(), back: item.back.trim() });
      }
      setActionNotice('أُضيفت ' + valid.length + ' بطاقات إلى مراجعاتك.' + (source.length > 8000 ? ' استُخدم أول 8000 حرف من النص.' : '') + ' افتح البطاقات التعليمية لبدء المراجعة.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر إنشاء البطاقات من النص.');
    } finally {
      setActionBusy(false);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStage('نُسخ النص إلى الحافظة');
    } catch {
      setError('لم يتمكن التطبيق من الوصول إلى الحافظة. حدّد النص وانسخه يدويًا.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4" dir="rtl">
      <PageTitle title="الماسح التعليمي الذكي" subtitle="حوّل صور صفحات الكتب والملفات المصوّرة إلى نص قابل للتحرير والنسخ." />
      <section className="card space-y-3">
        <div className="flex items-center gap-3">
          <span className="feature-icon feature-icon-blue"><ScanLine size={22} /></span>
          <div><h2 className="font-bold">مسح صفحة أو كتاب</h2><p className="text-xs text-muted">يدعم الصور وملفات PDF، مع التعرف على العربية والإنجليزية.</p></div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" className="btn btn-primary w-full" onClick={chooseFile} disabled={status === 'loading'}>
            <FileImage size={17} /> اختيار صورة أو PDF
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={capturePhoto} disabled={status === 'loading'}>
            <Camera size={17} /> تصوير بالكاميرا
          </button>
        </div>
        <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf" capture="environment" hidden onChange={processFile} />
        <p className="text-[11px] leading-5 text-muted">تُعالج الملفات داخل جهازك. يحتاج التعرف الضوئي إلى تنزيل بيانات اللغة عند أول استخدام؛ وبعد تنزيلها قد تتاح إعادة المعالجة دون اتصال بحسب تخزين المتصفح. الحد الأقصى 25 م.ب و12 صفحة PDF في العملية الواحدة.</p>
      </section>

      {status === 'loading' && (
        <section className="card space-y-3" aria-live="polite">
          <div className="flex items-center gap-2"><LoaderCircle className="animate-spin text-accent" size={19} /><strong className="text-sm">جارٍ معالجة الملف</strong></div>
          <p className="text-xs text-muted">{stage || 'تهيئة محرك التعرف الضوئي…'}</p>
          <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} /></div>
          <p className="text-left text-xs tabular-nums text-muted">{progress}%</p>
        </section>
      )}

      {error && <p className="rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm text-bad" role="alert">{error}</p>}

      {(status === 'done' || text) && (
        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2"><FileText className="shrink-0 text-accent" size={18} /><div className="min-w-0"><h2 className="font-bold">النص المستخرج</h2><p className="truncate text-xs text-muted">{fileName}</p></div></div>
            <button type="button" className="btn btn-ghost !px-2" onClick={reset} aria-label="مسح النتيجة"><Trash2 size={16} /></button>
          </div>
          <textarea className="input min-h-64 w-full resize-y leading-7" value={text} onChange={(event) => setText(event.target.value)} placeholder="سيظهر النص المستخرج هنا…" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary flex-1" onClick={() => void copyText()} disabled={!text.trim()}><Clipboard size={16} /> نسخ النص</button>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => sendToTutor('solve')} disabled={!text.trim()}>حلّها مع دليل</button>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => sendToTutor('similar')} disabled={!text.trim()}>مسائل مشابهة</button>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => sendToTutor('quiz')} disabled={!text.trim()}>اختبر فهمي</button>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => void createCardsFromScan()} disabled={!text.trim() || actionBusy}>{actionBusy ? 'جارٍ إنشاء البطاقات…' : 'حوّل النص إلى بطاقات'}</button>
            <button type="button" className="btn btn-secondary flex-1" onClick={() => { try { localStorage.setItem('masar-listen-prefill', text); window.location.hash = '#/listen-lessons'; } catch { setError('تعذّر تمرير النص تلقائيًا. انسخه والصقه في صفحة الاستماع.'); } }} disabled={!text.trim()}>الاستماع إلى النص</button>
          </div>
          {actionNotice && <p className="text-xs text-ok" role="status">{actionNotice}</p>}
          {stage === 'نُسخ النص إلى الحافظة' && <p className="text-xs text-ok" role="status">{stage}</p>}
        </section>
      )}
    </div>
  );
}
