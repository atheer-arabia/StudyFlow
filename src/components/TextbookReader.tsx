import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, List } from 'lucide-react';
import type { InAppTextbook } from '../lib/textbookContent';

export default function TextbookReader({ book, onClose }: { book: InAppTextbook; onClose: () => void }) {
  const lessons = useMemo(() => book.chapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => ({ chapterTitle: chapter.title, lesson })),
  ), [book]);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const current = lessons[lessonIndex];
  const page = current?.lesson.pages[pageIndex];
  const totalPages = current?.lesson.pages.length ?? 0;

  const selectLesson = (index: number) => {
    setLessonIndex(index);
    setPageIndex(0);
    setTocOpen(false);
  };
  const move = (direction: -1 | 1) => {
    if (direction === 1 && pageIndex + 1 < totalPages) setPageIndex((p) => p + 1);
    else if (direction === -1 && pageIndex > 0) setPageIndex((p) => p - 1);
    else {
      const nextLesson = lessonIndex + direction;
      if (nextLesson >= 0 && nextLesson < lessons.length) {
        setLessonIndex(nextLesson);
        setPageIndex(direction === 1 ? 0 : Math.max(0, lessons[nextLesson].lesson.pages.length - 1));
      }
    }
  };

  return (
    <section className="card space-y-4" dir="rtl" aria-label="قارئ الكتاب داخل مسار">
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <button type="button" className="btn btn-ghost !px-2" onClick={onClose} aria-label="العودة إلى المكتبة"><ArrowRight size={18} /></button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold">{book.title}</h2>
          <p className="text-xs text-muted">{book.subject} · {current?.chapterTitle ?? ''}</p>
        </div>
        <button type="button" className="btn btn-ghost !px-2" onClick={() => setTocOpen((v) => !v)} aria-expanded={tocOpen}><List size={18} /> الفهرس</button>
      </header>

      {tocOpen && (
        <nav className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2" aria-label="فهرس الكتاب">
          {lessons.map((item, index) => (
            <button key={item.lesson.id} type="button" onClick={() => selectLesson(index)}
              className={`block w-full rounded-lg px-3 py-2 text-right text-sm ${index === lessonIndex ? 'bg-accent/10 text-accent' : 'hover:bg-base'}`}>
              <span className="block text-[11px] text-muted">{item.chapterTitle}</span>{item.lesson.title}
            </button>
          ))}
        </nav>
      )}

      {current && page ? (
        <article className="mx-auto min-h-[48vh] max-w-2xl space-y-4 py-3">
          <div className="border-b border-line pb-3">
            <p className="text-xs text-muted">{current.chapterTitle}</p>
            <h3 className="mt-1 text-xl font-bold">{current.lesson.title}</h3>
            <p className="mt-1 text-xs text-muted">{page.title}</p>
          </div>
          {page.blocks.map((block, index) => {
            if (block.type === 'heading') return <h4 key={index} className="pt-2 text-lg font-bold">{block.text}</h4>;
            if (block.type === 'list') return <ul key={index} className="list-disc space-y-2 pr-6 leading-8">{(block.items ?? []).map((item, i) => <li key={i}>{item}</li>)}</ul>;
            return <p key={index} className="whitespace-pre-wrap text-[15px] leading-8">{block.text}</p>;
          })}
        </article>
      ) : (
        <p className="py-16 text-center text-sm text-muted">لا يوجد محتوى في هذا الدرس بعد.</p>
      )}

      <footer className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <button type="button" className="btn btn-secondary" onClick={() => move(-1)} disabled={lessonIndex === 0 && pageIndex === 0}><ChevronRight size={17} /> السابق</button>
        <span className="text-center text-xs tabular-nums text-muted">{lessonIndex + 1} / {lessons.length} · {pageIndex + 1} / {totalPages}</span>
        <button type="button" className="btn btn-primary" onClick={() => move(1)} disabled={lessonIndex === lessons.length - 1 && pageIndex === totalPages - 1}>التالي <ChevronLeft size={17} /></button>
      </footer>
      <p className="flex items-center justify-center gap-2 text-[11px] text-muted"><BookOpen size={14} /> قراءة داخل التطبيق · لا حاجة لفتح ملف خارجي</p>
    </section>
  );
}
