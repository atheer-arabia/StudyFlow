import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react';
import { PageTitle } from '../components/ui';
import { db } from '../db';
import { speak, stopSpeaking } from '../lib/voice';
import type { Book } from '../db';

const MAX_PAGES = 120;
const CHUNK_LENGTH = 420;

function splitForPlayback(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const sentences = normalized.split(/(?<=[.!?؟؛])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && (current.length + sentence.length + 1 > CHUNK_LENGTH)) {
      chunks.push(current.trim());
      current = '';
    }
    current += (current ? ' ' : '') + sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export default function ListenLessons() {
  const [books, setBooks] = useState<Book[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [chunks, setChunks] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<1 | 1.25 | 1.5>(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const activeRef = useRef(false);
  const chunksRef = useRef<string[]>([]);
  const indexRef = useRef(0);
  const rateRef = useRef<1 | 1.25 | 1.5>(1);

  useEffect(() => {
    let active = true;
    try {
      const prefill = localStorage.getItem('masar-listen-prefill');
      if (prefill) { setPastedText(prefill); localStorage.removeItem('masar-listen-prefill'); }
    } catch { /* التخزين المحلي غير متاح؛ يمكن لصق النص يدويًا. */ }
    void db.books.toArray().then(items => {
      if (!active) return;
      setBooks(items.sort((a,b) => a.title.localeCompare(b.title, 'ar')));
    }).catch(() => setError('تعذّر تحميل قائمة الكتب من المكتبة.'));
    return () => { active = false; stopSpeaking(); };
  }, []);

  useEffect(() => { chunksRef.current = chunks; }, [chunks]);
  useEffect(() => { indexRef.current = index; }, [index]);
  useEffect(() => { rateRef.current = rate; }, [rate]);

  const selectedBook = useMemo(() => books.find(book => book.id === selectedId), [books, selectedId]);

  const loadBook = async () => {
    if (!selectedBook || loading) return;
    activeRef.current = false;
    stopSpeaking();
    setPlaying(false);
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const cacheKey = `book-${selectedBook.id}`;
      const cached = await db.bookTexts.get(cacheKey);
      let pages = cached?.pages ?? [];
      if (!pages.length) {
        const file = await db.bookFiles.get(selectedBook.id);
        if (!file?.blob) throw new Error('ملف الكتاب غير موجود في التخزين المحلي.');
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data: await file.blob.arrayBuffer() }).promise;
        try {
          const pageCount = Math.min(pdf.numPages, MAX_PAGES);
          pages = [];
          for (let pageNo = 1; pageNo <= pageCount; pageNo++) {
            const page = await pdf.getPage(pageNo);
            const content = await page.getTextContent();
            const pageText = content.items.map(item => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim();
            pages.push(pageText);
          }
          await db.bookTexts.put({ key: cacheKey, name: selectedBook.title, pages, at: Date.now() });
          if (pdf.numPages > MAX_PAGES) setMessage(`تم استخراج أول ${MAX_PAGES} صفحة من أصل ${pdf.numPages} صفحة.`);
        } finally {
          await pdf.destroy();
        }
      }
      const fullText = pages.map((page, i) => page ? `الصفحة ${i+1}. ${page}` : '').filter(Boolean).join('\n');
      const nextChunks = splitForPlayback(fullText);
      if (!nextChunks.length) throw new Error('لم يحتوِ الملف على نص قابل للاستخراج. إذا كان PDF مصورًا، استخدم الماسح التعليمي أولًا ثم الصق النص هنا.');
      setChunks(nextChunks);
      chunksRef.current = nextChunks;
      setIndex(0);
      indexRef.current = 0;
      setMessage(`تم تجهيز ${nextChunks.length} مقطعًا صوتيًا من الكتاب.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر تجهيز نص الكتاب للاستماع.');
    } finally {
      setLoading(false);
    }
  };

  const preparePastedText = () => {
    const nextChunks = splitForPlayback(pastedText);
    if (!nextChunks.length) { setError('ألصق نص الدرس أولًا.'); return; }
    stop();
    setChunks(nextChunks);
    chunksRef.current = nextChunks;
    setIndex(0);
    indexRef.current = 0;
    setMessage(`تم تجهيز ${nextChunks.length} مقطعًا صوتيًا من النص.`);
    setError('');
  };

  const playFrom = (target: number) => {
    const current = chunksRef.current;
    if (!current.length || target < 0 || target >= current.length) {
      activeRef.current = false;
      setPlaying(false);
      return;
    }
    stopSpeaking();
    activeRef.current = true;
    indexRef.current = target;
    setIndex(target);
    setPlaying(true);
    speak(current[target], {
      onEnd: () => {
        if (!activeRef.current) return;
        const next = indexRef.current + 1;
        if (next < chunksRef.current.length) playFrom(next);
        else { activeRef.current = false; setPlaying(false); setMessage('انتهى الاستماع إلى الدرس.'); }
      },
      onError: text => { activeRef.current = false; setPlaying(false); setError(text); },
    }, { rate: rateRef.current, style: 'soft' });
  };

  const stop = () => {
    activeRef.current = false;
    stopSpeaking();
    setPlaying(false);
  };

  const changeRate = (value: string) => {
    const next = Number(value) as 1 | 1.25 | 1.5;
    rateRef.current = next;
    setRate(next);
    if (playing) playFrom(indexRef.current);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4" dir="rtl">
      <PageTitle title="الاستماع إلى الدروس" subtitle="حوّل كتب PDF المحفوظة في مكتبتك إلى درس صوتي، واستمع مع التحكم بالسرعة والتقدم." />
      <section className="card space-y-3">
        <div className="flex items-center gap-2"><BookOpen className="text-accent" size={20} /><h2 className="font-bold">استمع إلى نص درس</h2></div>
        <label htmlFor="listen-pasted-text" className="text-xs font-medium">ألصق نص الدرس أو النص المستخرج من الماسح</label>
        <textarea id="listen-pasted-text" className="input min-h-32 leading-7" value={pastedText} onChange={event => setPastedText(event.target.value)} placeholder="ضع نص الدرس هنا…" />
        <button type="button" className="btn btn-primary w-full" onClick={preparePastedText} disabled={!pastedText.trim()}>تجهيز النص للاستماع</button>
      </section>
      <section className="card space-y-3">
        <div className="flex items-center gap-2"><BookOpen className="text-accent" size={20} /><h2 className="font-bold">أو اختر كتابًا من مكتبتك</h2></div>
        <select className="input" aria-label="اختر كتابًا" value={selectedId} onChange={event => { setSelectedId(event.target.value ? Number(event.target.value) : ''); setChunks([]); setIndex(0); stop(); }}>
          <option value="">اختر ملف PDF…</option>
          {books.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}
        </select>
        <button type="button" className="btn btn-primary w-full" onClick={() => void loadBook()} disabled={!selectedBook || loading}>
          {loading ? 'جارٍ استخراج نص الكتاب…' : 'تجهيز الدرس للاستماع'}
        </button>
        {books.length === 0 && <p className="text-xs text-muted">أضف كتابًا بصيغة PDF من مكتبة الكتب أولًا.</p>}
      </section>

      {chunks.length > 0 && (
        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold">{selectedBook?.title ?? 'النص المجهز'}</h2><p className="text-xs text-muted">المقطع {index + 1} من {chunks.length}</p></div><Volume2 className="text-accent" size={22} /></div>
          <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-all" style={{width:`${((index+1)/chunks.length)*100}%`}} /></div>
          <p className="rounded-xl border border-line bg-base/40 p-4 text-sm leading-8">{chunks[index]}</p>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted" htmlFor="listen-rate">سرعة القراءة</label>
            <select id="listen-rate" className="input max-w-28" value={rate} onChange={event => changeRate(event.target.value)}>
              <option value="1">عادية</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option>
            </select>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <button type="button" className="btn btn-secondary" aria-label="المقطع السابق" onClick={() => playFrom(Math.max(0,index-1))}><SkipBack size={17}/></button>
            <button type="button" className="btn btn-primary col-span-2" onClick={() => playing ? stop() : playFrom(index)}>{playing ? <><Square size={15}/> إيقاف المقطع</> : <><Play size={17}/> تشغيل المقطع</>}</button>
            <button type="button" className="btn btn-secondary" aria-label="المقطع التالي" onClick={() => playFrom(Math.min(chunks.length-1,index+1))}><SkipForward size={17}/></button>
          </div>
        </section>
      )}
      {message && <p className="text-sm text-ok" role="status">{message}</p>}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <p className="text-[11px] leading-5 text-muted">تستخدم القراءة الصوتية محرك الصوت المثبت على جهازك أو المتصفح؛ توفر الصوت العربي وجودته يعتمدان على أصوات النظام. لا يُرفع ملف الكتاب إلى خادم خارجي.</p>
    </div>
  );
}
