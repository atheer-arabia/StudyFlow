import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BookOpen, Bookmark, BookmarkCheck, ChevronLeft, ChevronRight,
  List, Minus, Plus, Search, X,
} from 'lucide-react';
import type { InAppTextbook } from '../lib/textbookContent';
import { normalizeArabicSearchText } from '../lib/textbookSearch';

type ReaderLocation = { chapterId: string; lessonId: string; pageIndex: number };
type ReaderPage = ReaderLocation & {
  chapterTitle: string;
  lessonTitle: string;
  page: InAppTextbook['chapters'][number]['lessons'][number]['pages'][number];
};

const progressKey = (bookId: string) => `masar:textbook-progress:${bookId}`;
const bookmarksKey = (bookId: string) => `masar:textbook-bookmarks:${bookId}`;
const locationKey = (location: ReaderLocation) =>
  `${location.chapterId}:${location.lessonId}:${location.pageIndex}`;

function readStoredLocation(key: string): ReaderLocation | null {
  try {
    const value = localStorage.getItem(key);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<ReaderLocation>;
    if (typeof parsed.chapterId !== 'string' || typeof parsed.lessonId !== 'string' ||
        !Number.isInteger(parsed.pageIndex) || (parsed.pageIndex ?? -1) < 0) return null;
    return parsed as ReaderLocation;
  } catch {
    return null;
  }
}

function readStoredBookmarks(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export default function TextbookReader({ book, onClose }: { book: InAppTextbook; onClose: () => void }) {
  const pages = useMemo<ReaderPage[]>(() => book.chapters.flatMap((chapter) =>
    chapter.lessons.flatMap((lesson) => lesson.pages.map((page, pageIndex) => ({
      chapterId: chapter.id,
      lessonId: lesson.id,
      pageIndex,
      chapterTitle: chapter.title,
      lessonTitle: lesson.title,
      page,
    }))),
  ), [book]);

  const [pagePosition, setPagePosition] = useState(() => {
    const saved = readStoredLocation(progressKey(book.id));
    if (!saved) return 0;
    const index = pages.findIndex((page) => page.chapterId === saved.chapterId &&
      page.lessonId === saved.lessonId && page.pageIndex === saved.pageIndex);
    return index >= 0 ? index : 0;
  });
  const [tocOpen, setTocOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [fontSize, setFontSize] = useState(17);
  const [bookmarks, setBookmarks] = useState<string[]>(() => readStoredBookmarks(bookmarksKey(book.id)));

  const current = pages[pagePosition];
  const currentKey = current ? locationKey(current) : '';
  const query = normalizeArabicSearchText(search);
  const searchResults = useMemo(() => {
    if (!query) return [];
    return pages.flatMap((item, index) => {
      const content = normalizeArabicSearchText([item.chapterTitle, item.lessonTitle, item.page.title,
        ...item.page.blocks.flatMap((block) => [block.text ?? '', ...(block.items ?? []), ...(block.headers ?? []), ...(block.rows ?? []).flat()])]
        .join(' '));
      return content.includes(query) ? [{ index, ...item }] : [];
    });
  }, [pages, query]);

  useEffect(() => {
    if (!current) return;
    try {
      localStorage.setItem(progressKey(book.id), JSON.stringify({
        chapterId: current.chapterId,
        lessonId: current.lessonId,
        pageIndex: current.pageIndex,
      }));
    } catch {
      // Reading remains available when browser storage is unavailable.
    }
  }, [book.id, current]);

  useEffect(() => {
    try {
      localStorage.setItem(bookmarksKey(book.id), JSON.stringify(bookmarks));
    } catch {
      // Bookmarks are a convenience; storage failure must not block reading.
    }
  }, [book.id, bookmarks]);

  useEffect(() => {
    setPagePosition(0);
    setBookmarks(readStoredBookmarks(bookmarksKey(book.id)));
    setSearch('');
    setFontSize(17);
  }, [book.id]);

  const selectPage = (index: number) => {
    if (index < 0 || index >= pages.length) return;
    setPagePosition(index);
    setTocOpen(false);
    setSearchOpen(false);
  };

  const toggleBookmark = () => {
    if (!currentKey) return;
    setBookmarks((existing) => existing.includes(currentKey)
      ? existing.filter((key) => key !== currentKey)
      : [...existing, currentKey]);
  };

  const lessons = useMemo(() => book.chapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => ({
      chapterId: chapter.id,
      lessonId: lesson.id,
      chapterTitle: chapter.title,
      lessonTitle: lesson.title,
      firstPage: pages.findIndex((page) => page.lessonId === lesson.id && page.chapterId === chapter.id),
    })),
  ), [book, pages]);

  const activeLessonIndex = current
    ? lessons.findIndex((lesson) => lesson.lessonId === current.lessonId && lesson.chapterId === current.chapterId)
    : -1;

  return (
    <section className="card space-y-4" dir="rtl" aria-label="قارئ الكتاب داخل مسار">
      <header className="flex items-center gap-2 border-b border-line pb-3">
        <button type="button" className="btn btn-ghost !px-2" onClick={onClose} aria-label="العودة إلى المكتبة"><ArrowRight size={18} /></button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold">{book.title}</h2>
          <p className="text-xs text-muted">{book.subject} · {current?.chapterTitle ?? ''}</p>
        </div>
        <button type="button" className="btn btn-ghost !px-2" onClick={() => { setSearchOpen((v) => !v); setTocOpen(false); }} aria-label="البحث داخل الكتاب" aria-expanded={searchOpen}><Search size={18} /></button>
        <button type="button" className="btn btn-ghost !px-2" onClick={() => { setTocOpen((v) => !v); setSearchOpen(false); }} aria-expanded={tocOpen} aria-label="فهرس الكتاب"><List size={18} /></button>
      </header>

      {searchOpen && (
        <section className="space-y-2 rounded-xl border border-line p-3" aria-label="البحث داخل الكتاب">
          <div className="flex gap-2">
            <input autoFocus type="search" className="input min-w-0 flex-1" value={search}
              onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن كلمة أو عبارة…" aria-label="عبارة البحث" />
            <button type="button" className="btn btn-ghost" onClick={() => setSearch('')} aria-label="مسح البحث"><X size={17} /></button>
          </div>
          {query && <p className="text-xs text-muted">عدد النتائج: {searchResults.length}</p>}
          {query && searchResults.length === 0 && <p className="text-sm text-muted">لا توجد نتائج مطابقة في محتوى الكتاب المتاح.</p>}
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {searchResults.map((result) => (
              <button key={locationKey(result)} type="button" onClick={() => selectPage(result.index)}
                className="block w-full rounded-lg px-3 py-2 text-right text-sm hover:bg-base">
                <span className="block text-xs text-muted">{result.chapterTitle} · {result.lessonTitle}</span>
                <span className="font-medium">{result.page.title || 'صفحة من الدرس'}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {tocOpen && (
        <nav className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2" aria-label="فهرس الكتاب">
          {lessons.map((item) => (
            <button key={item.lessonId} type="button" onClick={() => selectPage(item.firstPage)}
              disabled={item.firstPage < 0}
              className={`block w-full rounded-lg px-3 py-2 text-right text-sm ${item.lessonId === current?.lessonId ? 'bg-accent/10 text-accent' : 'hover:bg-base'}`}>
              <span className="block text-[11px] text-muted">{item.chapterTitle}</span>{item.lessonTitle}
            </button>
          ))}
          {bookmarks.length > 0 && (
            <div className="mt-3 border-t border-line pt-2">
              <p className="px-3 py-1 text-xs font-semibold text-muted">الصفحات المحفوظة</p>
              {pages.map((item, index) => bookmarks.includes(locationKey(item)) ? (
                <button key={locationKey(item)} type="button" onClick={() => selectPage(index)}
                  className="block w-full rounded-lg px-3 py-2 text-right text-sm hover:bg-base">
                  <span className="block text-[11px] text-muted">{item.chapterTitle} · {item.lessonTitle}</span>{item.page.title || `صفحة ${item.pageIndex + 1}`}
                </button>
              ) : null)}
            </div>
          )}
        </nav>
      )}

      {current ? (
        <article className="mx-auto min-h-[48vh] max-w-2xl space-y-4 py-3">
          <div className="flex items-start gap-2 border-b border-line pb-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">{current.chapterTitle}</p>
              <h3 className="mt-1 text-xl font-bold">{current.lessonTitle}</h3>
              <p className="mt-1 text-xs text-muted">{current.page.title}</p>
            </div>
            <button type="button" className="btn btn-ghost !px-2" onClick={toggleBookmark}
              aria-label={bookmarks.includes(currentKey) ? 'إزالة العلامة المرجعية' : 'حفظ الصفحة بعلامة مرجعية'}
              title={bookmarks.includes(currentKey) ? 'إزالة العلامة المرجعية' : 'حفظ الصفحة'}>
              {bookmarks.includes(currentKey) ? <BookmarkCheck size={19} className="text-accent" /> : <Bookmark size={19} />}
            </button>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-base/50 px-3 py-2">
            <span className="text-xs text-muted">حجم الخط</span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-ghost !px-2 !py-1" onClick={() => setFontSize((size) => Math.max(14, size - 1))} disabled={fontSize <= 14} aria-label="تصغير الخط"><Minus size={16} /></button>
              <span className="min-w-8 text-center text-xs tabular-nums">{fontSize}</span>
              <button type="button" className="btn btn-ghost !px-2 !py-1" onClick={() => setFontSize((size) => Math.min(24, size + 1))} disabled={fontSize >= 24} aria-label="تكبير الخط"><Plus size={16} /></button>
            </div>
          </div>
          <div style={{ fontSize: `${fontSize}px` }} className="space-y-4 leading-[2]">
            {current.page.blocks.map((block, index) => {
              if (block.type === 'heading') {
                const HeadingTag = block.level === 1 ? 'h2' : block.level === 3 ? 'h5' : 'h4';
                return <HeadingTag key={index} className="pt-2 text-[1.15em] font-bold">{block.text}</HeadingTag>;
              }
              if (block.type === 'list') {
                const ListTag = block.ordered ? 'ol' : 'ul';
                return <ListTag key={index} className={`space-y-2 pr-6 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>{(block.items ?? []).map((item, i) => <li key={i}>{item}</li>)}</ListTag>;
              }
              if (block.type === 'definition') return (
                <aside key={index} className="rounded-xl border-r-4 border-accent bg-accent/5 p-4">
                  <p className="mb-1 text-xs font-bold text-accent">{block.label || 'تعريف'}</p>
                  <p className="whitespace-pre-wrap font-medium">{block.text}</p>
                </aside>
              );
              if (block.type === 'callout') return (
                <aside key={index} className="rounded-xl border border-line bg-base/70 p-4">
                  <p className="mb-1 text-xs font-bold text-accent">{block.label || (block.tone === 'warning' ? 'تنبيه' : block.tone === 'conclusion' ? 'استنتاج' : 'ملاحظة')}</p>
                  <p className="whitespace-pre-wrap">{block.text}</p>
                </aside>
              );
              if (block.type === 'poem' || block.type === 'verse') return (
                <figure key={index} className="rounded-xl bg-base/60 p-4 text-center">
                  <div className="grid grid-cols-2 gap-3 text-[0.95em] font-medium">
                    <p>{block.صدر || block.text || ''}</p><p>{block.عجز || ''}</p>
                  </div>
                  {block.caption && <figcaption className="mt-2 text-xs text-muted">{block.caption}</figcaption>}
                </figure>
              );
              if (block.type === 'table') return (
                <figure key={index} className="space-y-1">
                  <div className="overflow-x-auto rounded-lg border border-line">
                    <table className="min-w-full border-collapse text-sm">
                      {block.headers?.length ? <thead><tr>{block.headers.map((header, i) => <th key={i} className="border-b border-line bg-base px-3 py-2 text-right font-bold">{header}</th>)}</tr></thead> : null}
                      <tbody>{(block.rows ?? []).map((row, ri) => <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="border-b border-line/60 px-3 py-2 align-top">{cell}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                  {block.caption && <figcaption className="text-xs text-muted">{block.caption}</figcaption>}
                </figure>
              );
              if (block.type === 'formula') return (
                <figure key={index} className="overflow-x-auto rounded-xl border border-line bg-base/60 p-4">
                  <p className="mb-2 text-xs text-muted">معادلة</p>
                  <pre dir="ltr" className="whitespace-pre-wrap text-center font-mono text-sm">{block.latex || block.text}</pre>
                  {block.caption && <figcaption className="mt-2 text-xs text-muted">{block.caption}</figcaption>}
                </figure>
              );
              if (block.type === 'image') return (
                <figure key={index} className="rounded-xl border border-dashed border-line bg-base/40 p-4 text-center">
                  <p className="text-sm font-medium">{block.alt || 'رسم أو صورة تعليمية'}</p>
                  <p className="mt-1 text-xs text-muted">{block.caption || (block.assetId ? `وسيط: ${block.assetId}` : 'لم يُربط ملف الصورة بعد')}</p>
                </figure>
              );
              return <p key={index} className="whitespace-pre-wrap">{block.text}</p>;
            })}
          </div>
        </article>
      ) : (
        <p className="py-16 text-center text-sm text-muted">لا يوجد محتوى في هذا الكتاب بعد.</p>
      )}

      <footer className="space-y-2 border-t border-line pt-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-base" role="progressbar" aria-label="تقدم القراءة"
          aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={current ? pagePosition + 1 : 0}>
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pages.length ? ((pagePosition + 1) / pages.length) * 100 : 0}%` }} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="btn btn-secondary" onClick={() => selectPage(pagePosition - 1)} disabled={pagePosition <= 0}><ChevronRight size={17} /> السابق</button>
          <span className="text-center text-xs tabular-nums text-muted">
            {activeLessonIndex + 1} / {lessons.length} · {pagePosition + 1} / {pages.length}
          </span>
          <button type="button" className="btn btn-primary" onClick={() => selectPage(pagePosition + 1)} disabled={pagePosition >= pages.length - 1}>التالي <ChevronLeft size={17} /></button>
        </div>
      </footer>
      <p className="flex items-center justify-center gap-2 text-[11px] text-muted"><BookOpen size={14} /> يُحفظ موضع القراءة والعلامات على هذا الجهاز</p>
    </section>
  );
}
