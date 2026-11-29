import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BookOpen, Bookmark, BookmarkCheck, ChevronLeft, ChevronRight,
  List, Minus, Plus, Search, X,
} from 'lucide-react';
import type { InAppTextbook, TextbookBookmark, TextHighlightAndNote } from '../lib/textbookContent';
import {
  deleteBookmark, getBookAsset, getReadingProgress, hasLegacyReaderMigrationCompleted,
  listBookChapters, listBookmarks, listBookNotes, markLegacyReaderMigrationCompleted,
  saveBookmark, saveHighlightOrNote, saveReadingProgress,
} from '../lib/textbookStorage';
import {
  ensureBookSearchIndex, normalizeArabicSearchText, searchBookIndex,
} from '../lib/textbookSearch';
import type { BookChapterContent } from '../lib/textbookContent';
import { renderFormulaSafely } from '../lib/textbookMath';
import 'katex/dist/katex.min.css';

type ReaderLocation = { chapterId: string; lessonId: string; pageIndex: number };
type ReaderPage = ReaderLocation & {
  chapterTitle: string;
  lessonTitle: string;
  page: InAppTextbook['chapters'][number]['lessons'][number]['pages'][number];
};

const progressKey = (bookId: string) => `masar:textbook-progress:${bookId}`;
const bookmarksKey = (bookId: string) => `masar:textbook-bookmarks:${bookId}`;
const notesKey = (bookId: string) => `masar:textbook-notes:${bookId}`;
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

function CachedTextbookImage({ bookId, assetId, alt, caption }: {
  bookId: string; assetId: string; alt: string; caption?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    getBookAsset(bookId, assetId).then((asset) => {
      if (cancelled || !asset || !(asset.blob instanceof Blob) || asset.blob.size === 0) return;
      objectUrl = URL.createObjectURL(asset.blob);
      setSrc(objectUrl);
    }).catch(() => {
      // Never request a remote asset before checking the local Blob store.
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookId, assetId]);

  return src ? (
    <figure className="space-y-1">
      <img src={src} alt={alt || 'صورة تعليمية'} className="mx-auto max-h-[70vh] max-w-full rounded-lg object-contain" />
      {caption && <figcaption className="text-center text-xs text-muted">{caption}</figcaption>}
    </figure>
  ) : (
    <figure className="rounded-xl border border-dashed border-line bg-base/40 p-4 text-center">
      <p className="text-sm font-medium">{alt || 'رسم أو صورة تعليمية'}</p>
      <p className="mt-1 text-xs text-muted">الصورة غير متاحة في التخزين المحلي لهذا الجهاز</p>
    </figure>
  );
}


function TextbookFormula({ latex, caption }: { latex: string; caption?: string }) {
  const rendered = renderFormulaSafely(latex);

  return (
    <figure className="overflow-x-auto rounded-xl border border-line bg-base/60 p-4">
      <p className="mb-2 text-xs text-muted">معادلة</p>
      {rendered.html ? (
        <div
          dir="ltr"
          className="min-w-max text-center text-main"
          role="img"
          aria-label="معادلة رياضية"
          // KaTeX generates this markup locally; trust remains disabled in its renderer.
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      ) : (
        <div role="alert" className="space-y-2">
          <pre dir="ltr" className="whitespace-pre-wrap text-center font-mono text-sm">{latex || '—'}</pre>
          <p className="text-center text-xs text-muted">تعذر تنسيق هذه المعادلة؛ عُرض نصها الأصلي بدلاً من إيقاف القارئ.</p>
        </div>
      )}
      {caption && <figcaption className="mt-2 text-xs text-muted">{caption}</figcaption>}
    </figure>
  );
}

export default function TextbookReader({ book, onClose }: { book: InAppTextbook; onClose: () => void }) {
  const [chapters, setChapters] = useState(book.chapters);
  const [storageReady, setStorageReady] = useState(false);
  const [chaptersReadyFor, setChaptersReadyFor] = useState<string | null>(null);
  const [notes, setNotes] = useState<TextHighlightAndNote[]>([]);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    let cancelled = false;
    setChaptersReadyFor(null);
    setChapters(book.chapters);
    listBookChapters(book.id).then((stored) => {
      if (cancelled) return;
      if (stored.length > 0) {
        setChapters(stored.map((chapter) => ({
          id: chapter.chapterId,
          title: book.chapters.find((item) => item.id === chapter.chapterId)?.title ?? chapter.chapterId,
          lessons: chapter.lessons,
        })));
      }
      setChaptersReadyFor(book.id);
    }).catch(() => {
      // Fall back to the bundled legacy model if IndexedDB is unavailable.
      if (!cancelled) setChaptersReadyFor(book.id);
    });
    return () => { cancelled = true; };
  }, [book.id, book.chapters]);

  const pages = useMemo<ReaderPage[]>(() => chapters.flatMap((chapter) =>
    chapter.lessons.flatMap((lesson) => lesson.pages.map((page, pageIndex) => ({
      chapterId: chapter.id,
      lessonId: lesson.id,
      pageIndex,
      chapterTitle: chapter.title,
      lessonTitle: lesson.title,
      page: { ...page, pageNumber: page.pageNumber ?? (lesson.startPage ?? 1) + pageIndex },
    }))),
  ), [chapters]);

  const [pagePosition, setPagePosition] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [fontSize, setFontSize] = useState(17);
  const [bookmarks, setBookmarks] = useState<TextbookBookmark[]>([]);
  const bookmarkKeys = useMemo(() => new Set(bookmarks.map((item) => {
    const pageIndex = pages.findIndex((page) => page.chapterId === item.chapterId &&
      page.lessonId === item.lessonId && (page.page.pageNumber ?? page.pageIndex + 1) === item.pageNumber);
    return pageIndex >= 0 ? locationKey(pages[pageIndex]) : '';
  }).filter(Boolean)), [bookmarks, pages]);

  const current = pages[pagePosition];
  const currentKey = current ? locationKey(current) : '';
  const query = normalizeArabicSearchText(search);
  const [indexedSearchResults, setIndexedSearchResults] = useState<Array<ReaderPage & { index: number }>>([]);
  const fallbackSearchResults = useMemo(() => {
    if (!query || book.contentVersion) return [];
    return pages.flatMap((item, index) => {
      const content = normalizeArabicSearchText([item.chapterTitle, item.lessonTitle, item.page.title,
        ...item.page.blocks.flatMap((block) => [block.text ?? '', ...(block.items ?? []), ...(block.headers ?? []), ...(block.rows ?? []).flat()])]
        .join(' '));
      return content.includes(query) ? [{ index, ...item }] : [];
    });
  }, [pages, query, book.contentVersion]);
  const searchResults = book.contentVersion ? indexedSearchResults : fallbackSearchResults;

  useEffect(() => {
    if (!book.contentVersion || chaptersReadyFor !== book.id || !query) {
      setIndexedSearchResults([]);
      return;
    }
    let cancelled = false;
    const chapterContents: BookChapterContent[] = chapters.map((chapter) => ({
      bookId: book.id,
      chapterId: chapter.id,
      version: book.contentVersion ?? 1,
      lessons: chapter.lessons,
    }));
    ensureBookSearchIndex(book.id, book.contentVersion, chapterContents)
      .then(() => searchBookIndex(book.id, book.contentVersion as number, query))
      .then((hits) => {
        if (cancelled) return;
        const results = hits.flatMap((hit) => {
          const index = pages.findIndex((page) => page.chapterId === hit.chapterId &&
            page.lessonId === hit.lessonId &&
            (page.page.pageNumber ?? page.pageIndex + 1) === hit.pageNumber);
          return index >= 0 ? [{ ...pages[index], index }] : [];
        });
        setIndexedSearchResults(results);
      })
      .catch(() => {
        if (!cancelled) setIndexedSearchResults([]);
      });
    return () => { cancelled = true; };
  }, [book.id, book.contentVersion, chapters, chaptersReadyFor, pages, query]);

  useEffect(() => {
    if (chaptersReadyFor !== book.id) return;
    let cancelled = false;
    setStorageReady(false);
    Promise.all([getReadingProgress(book.id), listBookmarks(book.id), listBookNotes(book.id),
      hasLegacyReaderMigrationCompleted(book.id)])
      .then(async ([progress, storedBookmarks, storedNotes, migrated]) => {
        if (cancelled) return;
        let nextProgress = progress;
        let nextBookmarks = storedBookmarks;
        let nextNotes = storedNotes;

        // Import legacy localStorage data once, and only fill records absent from IndexedDB.
        if (!migrated) {
          if (!nextProgress) {
            const legacy = readStoredLocation(progressKey(book.id));
            if (legacy) {
              const legacyPage = pages.find((page) => page.chapterId === legacy.chapterId &&
                page.lessonId === legacy.lessonId && page.pageIndex === legacy.pageIndex);
              if (legacyPage) {
                nextProgress = {
                  bookId: book.id, chapterId: legacyPage.chapterId, lessonId: legacyPage.lessonId,
                  pageNumber: legacyPage.page.pageNumber ?? legacyPage.pageIndex + 1,
                  scrollOffset: 0, updatedAt: Date.now(),
                };
                await saveReadingProgress(nextProgress);
              }
            }
          }
          if (nextBookmarks.length === 0) {
            nextBookmarks = readStoredBookmarks(bookmarksKey(book.id)).flatMap((key): TextbookBookmark[] => {
              const page = pages.find((item) => locationKey(item) === key);
              return page ? [{
                id: `${book.id}:${key}`, bookId: book.id, chapterId: page.chapterId,
                lessonId: page.lessonId, pageNumber: page.page.pageNumber ?? page.pageIndex + 1,
                label: page.page.title || page.lessonTitle, createdAt: Date.now(),
              }] : [];
            });
            await Promise.all(nextBookmarks.map((item) => saveBookmark(item)));
          }
          if (nextNotes.length === 0) {
            try {
              const legacyNotes: unknown = JSON.parse(localStorage.getItem(notesKey(book.id)) ?? '[]');
              if (Array.isArray(legacyNotes)) {
                nextNotes = legacyNotes.filter((item): item is TextHighlightAndNote =>
                  item && typeof item === 'object' && typeof item.id === 'string' &&
                  typeof item.note === 'string' && item.bookId === book.id);
                await Promise.all(nextNotes.map((item) => saveHighlightOrNote(item)));
              }
            } catch { /* Ignore malformed or unavailable legacy notes. */ }
          }
          // Write the marker only after every required import has completed.
          await markLegacyReaderMigrationCompleted(book.id);
        }

        if (cancelled) return;
        if (nextProgress) {
          const target = pages.findIndex((page) => page.chapterId === nextProgress?.chapterId &&
            page.lessonId === nextProgress?.lessonId &&
            (page.page.pageNumber ?? page.pageIndex + 1) === nextProgress?.pageNumber);
          if (target >= 0) setPagePosition(target);
        }
        setBookmarks(nextBookmarks);
        setNotes(nextNotes);
        setStorageReady(true);
      }).catch(() => {
        if (cancelled) return;
        // IndexedDB failure keeps the legacy experience readable without claiming migration.
        const legacy = readStoredLocation(progressKey(book.id));
        if (legacy) {
          const target = pages.findIndex((page) => page.chapterId === legacy.chapterId &&
            page.lessonId === legacy.lessonId && page.pageIndex === legacy.pageIndex);
          if (target >= 0) setPagePosition(target);
        }
        setBookmarks(readStoredBookmarks(bookmarksKey(book.id)).flatMap((key): TextbookBookmark[] => {
          const page = pages.find((item) => locationKey(item) === key);
          return page ? [{
            id: `${book.id}:${key}`, bookId: book.id, chapterId: page.chapterId,
            lessonId: page.lessonId, pageNumber: page.page.pageNumber ?? page.pageIndex + 1,
            label: page.page.title || page.lessonTitle, createdAt: Date.now(),
          }] : [];
        }));
        try {
          const legacyNotes: unknown = JSON.parse(localStorage.getItem(notesKey(book.id)) ?? '[]');
          if (Array.isArray(legacyNotes)) setNotes(legacyNotes.filter((item): item is TextHighlightAndNote =>
            item && typeof item === 'object' && typeof item.id === 'string' &&
            typeof item.note === 'string' && item.bookId === book.id));
        } catch { /* Ignore unavailable legacy notes. */ }
        setStorageReady(true);
      });
    setSearch('');
    setFontSize(17);
    return () => { cancelled = true; };
  }, [book.id, pages, chaptersReadyFor]);

  useEffect(() => {
    if (!current || !storageReady) return;
    void saveReadingProgress({
      bookId: book.id, chapterId: current.chapterId, lessonId: current.lessonId,
      pageNumber: current.page.pageNumber ?? current.pageIndex + 1,
      scrollOffset: 0, updatedAt: Date.now(),
    }).catch(() => {
      // Keep the localStorage recovery copy below when IndexedDB is unavailable.
    });
    try {
      localStorage.setItem(progressKey(book.id), JSON.stringify({
        chapterId: current.chapterId, lessonId: current.lessonId, pageIndex: current.pageIndex,
      }));
    } catch { /* Legacy recovery copy is best-effort. */ }
  }, [book.id, current, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem(bookmarksKey(book.id), JSON.stringify(
        bookmarks.map((item) => {
          const index = pages.findIndex((page) => page.chapterId === item.chapterId &&
            page.lessonId === item.lessonId && (page.page.pageNumber ?? page.pageIndex + 1) === item.pageNumber);
          return index >= 0 ? locationKey(pages[index]) : '';
        }).filter(Boolean),
      ));
    } catch { /* Legacy recovery copy is best-effort. */ }
  }, [book.id, bookmarks, pages, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try { localStorage.setItem(notesKey(book.id), JSON.stringify(notes)); }
    catch { /* Local notes backup is best-effort. */ }
  }, [book.id, notes, storageReady]);

  const selectPage = (index: number) => {
    if (index < 0 || index >= pages.length) return;
    setPagePosition(index);
    setTocOpen(false);
    setSearchOpen(false);
  };

  const currentBookmark = current ? bookmarks.find((item) =>
    item.chapterId === current.chapterId && item.lessonId === current.lessonId &&
    item.pageNumber === (current.page.pageNumber ?? current.pageIndex + 1)) : undefined;

  const toggleBookmark = () => {
    if (!current || !storageReady) return;
    if (currentBookmark) {
      setBookmarks((existing) => existing.filter((item) => item.id !== currentBookmark.id));
      void deleteBookmark(currentBookmark.id).catch(() => { /* Local fallback remains available. */ });
      return;
    }
    const bookmark: TextbookBookmark = {
      id: `${book.id}:${currentKey}`, bookId: book.id,
      chapterId: current.chapterId, lessonId: current.lessonId,
      pageNumber: current.page.pageNumber ?? current.pageIndex + 1,
      label: current.page.title || current.lessonTitle, createdAt: Date.now(),
    };
    setBookmarks((existing) => [...existing, bookmark]);
    void saveBookmark(bookmark).catch(() => { /* Local fallback remains available. */ });
  };

  const addNote = () => {
    if (!current || !noteDraft.trim()) return;
    const note: TextHighlightAndNote = {
      id: `${book.id}:${currentKey}:note:${Date.now()}`,
      bookId: book.id, chapterId: current.chapterId, lessonId: current.lessonId,
      pageNumber: current.page.pageNumber ?? current.pageIndex + 1,
      selectedText: '', color: 'gold', note: noteDraft.trim(), createdAt: Date.now(),
    };
    setNotes((existing) => [...existing, note]);
    setNoteDraft('');
    void saveHighlightOrNote(note).catch(() => { /* In-memory note remains visible for this session. */ });
  };

  const lessons = useMemo(() => chapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => ({
      chapterId: chapter.id,
      lessonId: lesson.id,
      chapterTitle: chapter.title,
      lessonTitle: lesson.title,
      firstPage: pages.findIndex((page) => page.lessonId === lesson.id && page.chapterId === chapter.id),
    })),
  ), [chapters, pages]);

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
              {pages.map((item, index) => bookmarkKeys.has(locationKey(item)) ? (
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
              aria-label={currentBookmark ? 'إزالة العلامة المرجعية' : 'حفظ الصفحة بعلامة مرجعية'}
              title={currentBookmark ? 'إزالة العلامة المرجعية' : 'حفظ الصفحة'}>
              {currentBookmark ? <BookmarkCheck size={19} className="text-accent" /> : <Bookmark size={19} />}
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
                <TextbookFormula key={index} latex={block.latex || block.text || ''} caption={block.caption} />
              );
              if (block.type === 'image') return block.assetId ? (
                <CachedTextbookImage key={index} bookId={book.id} assetId={block.assetId}
                  alt={block.alt || 'صورة تعليمية'} caption={block.caption} />
              ) : (
                <figure key={index} className="rounded-xl border border-dashed border-line bg-base/40 p-4 text-center">
                  <p className="text-sm font-medium">{block.alt || 'رسم أو صورة تعليمية'}</p>
                  <p className="mt-1 text-xs text-muted">لم يُحدد معرّف للصورة</p>
                </figure>
              );
              return <p key={index} className="whitespace-pre-wrap">{block.text}</p>;
            })}
          </div>
        </article>
      ) : (
        <p className="py-16 text-center text-sm text-muted">لا يوجد محتوى في هذا الكتاب بعد.</p>
      )}

      <section className="space-y-3 rounded-xl border border-line p-3" aria-label="ملاحظات القراءة">
        <h4 className="text-sm font-bold">ملاحظاتي على هذه الصفحة</h4>
        <textarea className="input min-h-20 w-full" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)}
          placeholder="أضف ملاحظة دراسية…" aria-label="ملاحظة دراسية" />
        <button type="button" className="btn btn-secondary" onClick={addNote} disabled={!noteDraft.trim() || !current || !storageReady}>حفظ الملاحظة</button>
        {notes.filter((note) => current && note.chapterId === current.chapterId &&
          note.lessonId === current.lessonId && note.pageNumber === (current.page.pageNumber ?? current.pageIndex + 1))
          .map((note) => <p key={note.id} className="rounded-lg bg-base/60 p-3 text-sm whitespace-pre-wrap">{note.note}</p>)}
      </section>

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
      <p className="flex items-center justify-center gap-2 text-[11px] text-muted"><BookOpen size={14} /> تُحفظ القراءة والعلامات والملاحظات محلياً داخل مسار</p>
    </section>
  );
}
