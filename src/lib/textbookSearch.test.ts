import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BookChapterContent, BookManifest } from './textbookContent';
import { saveBookManifest, textbookDb } from './textbookStorage';
import {
  buildBookSearchIndex,
  ensureBookSearchIndex,
  normalizeArabicSearchText,
  searchAcrossBooks,
  searchBookIndex,
  searchChapterContent,
} from './textbookSearch';

const chapter = (bookId: string, chapterId = 'chapter-1'): BookChapterContent => ({
  bookId,
  chapterId,
  version: 1,
  lessons: [{
    id: 'lesson-1',
    title: 'درس التاريخ',
    startPage: 12,
    pages: [{
      title: 'عنوان الصفحة',
      blocks: [{ type: 'paragraph', text: 'أَإِآثار الحضارة، والفتى والفتاة في المدرسة.' }],
    }],
  }],
});

const manifest = (id: string, tracks: BookManifest['tracks']): BookManifest => ({
  id,
  title: id === 'literary-book' ? 'كتاب الأدبي' : 'كتاب العلمي',
  subject: 'التاريخ',
  tracks,
  academicYear: '2026–2027',
  version: 1,
  contentHash: `hash-${id}`,
  totalPages: 1,
  estimatedSizeKB: 1,
  sourceUrl: 'https://example.invalid/book',
  verificationNote: 'fixture',
  toc: [],
});

describe('Arabic textbook search', () => {
  beforeEach(async () => {
    await textbookDb.delete();
    await textbookDb.open();
  });

  it('normalizes hamza variants, diacritics, tatweel, alif maqsura, and ta marbuta', () => {
    expect(['أثر', 'إثر', 'آثر'].map(normalizeArabicSearchText)).toEqual(['اثر', 'اثر', 'اثر']);
    expect(normalizeArabicSearchText('آثَار')).toBe('اثار');
    expect(normalizeArabicSearchText('الفَتَى')).toBe('الفتى'.replace('ى', 'ي'));
    expect(normalizeArabicSearchText('مدرســــة')).toBe('مدرسه');
    expect(normalizeArabicSearchText('مُعَلِّم')).toBe('معلم');
  });

  it('builds a normalized token index and keeps printed page numbering', () => {
    const index = buildBookSearchIndex('literary-book', 1, [chapter('literary-book')]);
    expect(index.terms['اثار']).toHaveLength(1);
    expect(index.terms['الفتى'.replace('ى', 'ي')]).toHaveLength(1);
    expect(index.terms['الفتاه']).toHaveLength(1);
    expect(index.terms['التاريخ'][0].pageNumber).toBe(12);
  });

  it('returns equivalent page matches from the indexed and legacy fallback paths', async () => {
    const source = chapter('literary-book');
    await ensureBookSearchIndex('literary-book', 1, [source]);
    const indexed = await searchBookIndex('literary-book', 1, 'آثار الفتاة');
    const fallback = searchChapterContent(source, 'آثار الفتاة');
    expect(indexed.map((hit) => [hit.chapterId, hit.lessonId, hit.pageNumber]))
      .toEqual(fallback.map((hit) => [hit.chapterId, hit.lessonId, hit.pageNumber]));
  });

  it('filters cross-book results by selected school track and book IDs', async () => {
    await saveBookManifest(manifest('literary-book', ['literary']));
    await saveBookManifest(manifest('scientific-book', ['scientific']));
    await ensureBookSearchIndex('literary-book', 1, [chapter('literary-book')]);
    await ensureBookSearchIndex('scientific-book', 1, [chapter('scientific-book')]);

    const literary = await searchAcrossBooks('التاريخ', { tracks: ['literary'] });
    expect(literary.map((hit) => hit.bookId)).toEqual(['literary-book']);

    const selectedBook = await searchAcrossBooks('التاريخ', {
      bookIds: ['scientific-book'],
      tracks: ['scientific'],
    });
    expect(selectedBook.map((hit) => hit.bookId)).toEqual(['scientific-book']);
  });
});
