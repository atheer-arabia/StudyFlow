import { renderFormulaSafely } from '../lib/textbookMath';
import 'katex/dist/katex.min.css';

type TextbookFormulaProps = { latex: string; caption?: string };

export default function TextbookFormula({ latex, caption }: TextbookFormulaProps) {
  const rendered = renderFormulaSafely(latex);

  return (
    <figure className="textbook-formula-figure rounded-xl border border-line bg-base/60 p-3 sm:p-4" dir="rtl">
      <p className="mb-2 text-xs text-muted">معادلة</p>
      {rendered.html ? (
        <div
          className="textbook-formula-scroll"
          dir="ltr"
          role="region"
          aria-label="منطقة تمرير المعادلة"
          tabIndex={0}
        >
          <div
            className="textbook-formula-content text-main"
            dir="ltr"
            role="img"
            aria-label="معادلة رياضية"
            // KaTeX generates this markup locally; trust remains disabled in its renderer.
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />
        </div>
      ) : (
        <div role="alert" className="space-y-2">
          <pre dir="ltr" className="textbook-formula-fallback whitespace-pre-wrap text-center font-mono text-sm">{latex || '—'}</pre>
          <p className="text-center text-xs text-muted">تعذر تنسيق هذه المعادلة؛ عُرض نصها الأصلي بدلاً من إيقاف القارئ.</p>
        </div>
      )}
      {caption && <figcaption className="mt-2 text-xs text-muted" dir="rtl">{caption}</figcaption>}
    </figure>
  );
}
