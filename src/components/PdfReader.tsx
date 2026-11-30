import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, Minus, Plus, X } from 'lucide-react';

type PdfDocument = {
  numPages: number;
  getPage: (page: number) => Promise<{
    getViewport: (options: { scale: number }) => { width: number; height: number };
    render: (options: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void>; cancel: () => void };
  }>;
  destroy: () => Promise<void>;
};

export default function PdfReader({ file, title, onClose }: { file: Blob; title: string; onClose: () => void }) {
  const [document, setDocument] = useState<PdfDocument | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: PdfDocument | null = null;

    const load = async () => {
      setLoading(true);
      setRendering(false);
      setDocument(null);
      setPages(0);
      setPage(1);
      setError('');
      try {
        // @ts-ignore pdf.js legacy build supports Android WebView and modern browsers.
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        // @ts-ignore Vite resolves the worker asset URL at build time.
        const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default as string;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const task = pdfjs.getDocument({ data: bytes, useSystemFonts: true, isEvalSupported: false });
        const pdf = await task.promise as unknown as PdfDocument;
        if (cancelled) {
          await pdf.destroy();
          return;
        }
        loaded = pdf;
        setDocument(pdf);
        setPages(pdf.numPages);
        setPage(1);
      } catch {
        if (!cancelled) setError('تعذّر فتح ملف PDF. قد يكون الملف تالفاً أو محمياً بكلمة مرور.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (loaded) void loaded.destroy();
    };
  }, [file]);

  useEffect(() => {
    if (!document || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;

    const render = async () => {
      setRendering(true);
      setError('');
      try {
        const pdfPage = await document.getPage(page);
        if (cancelled || !canvasRef.current) return;
        const viewport = pdfPage.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Canvas unavailable');
        const pixelRatio = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(viewport.width, viewport.height)));
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        renderTask = pdfPage.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (cause) {
        if (!cancelled && !(cause instanceof Error && cause.name === 'RenderingCancelledException')) {
          setError('تعذّر عرض هذه الصفحة. جرّب تصغير التكبير أو إعادة فتح الكتاب.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void render();
    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* render already completed */ }
    };
  }, [document, page, zoom]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#071321] text-white" role="dialog" aria-modal="true" aria-label={`قارئ PDF: ${title}`}>
      <header className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-3">
        <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-white/10" aria-label="إغلاق قارئ PDF"><X size={20} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="text-xs text-white/60">{pages ? `صفحة ${page} من ${pages}` : 'قارئ الكتب'}</p>
        </div>
        <button type="button" disabled={zoom <= 0.7} onClick={() => setZoom((v) => Math.max(0.7, Math.round((v - 0.15) * 100) / 100))} className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30" aria-label="تصغير"><Minus size={18} /></button>
        <span className="min-w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" disabled={zoom >= 2.4} onClick={() => setZoom((v) => Math.min(2.4, Math.round((v + 0.15) * 100) / 100))} className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30" aria-label="تكبير"><Plus size={18} /></button>
      </header>

      <main className="min-h-0 flex-1 overflow-auto p-2 sm:p-4">
        {(loading || rendering) && (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-white/70">
            <LoaderCircle className="animate-spin" size={18} /> {loading ? 'جارٍ تحميل الكتاب…' : 'جارٍ عرض الصفحة…'}
          </div>
        )}
        {error ? (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border border-red-300/20 bg-red-400/10 p-5 text-center text-sm leading-7 text-red-100" role="alert">{error}</div>
        ) : (
          <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-lg bg-white shadow-2xl">
            <canvas ref={canvasRef} className="block h-auto w-full" aria-label={`صفحة ${page}`} />
          </div>
        )}
      </main>

      <footer className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-3">
        <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((v) => Math.max(1, v - 1))} className="btn btn-ghost text-white disabled:opacity-30"><ChevronRight size={18} /> السابقة</button>
        <span className="text-xs text-white/60">{pages ? `${page} / ${pages}` : '—'}</span>
        <button type="button" disabled={page >= pages || loading} onClick={() => setPage((v) => Math.min(pages, v + 1))} className="btn btn-ghost text-white disabled:opacity-30">التالية <ChevronLeft size={18} /></button>
      </footer>
    </div>
  );
}
