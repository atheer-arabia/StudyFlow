import type { BookChapterContent } from './textbookContent';
import {
  getSearchIndex,
  saveSearchIndex,
  listBookManifests,
  type SearchIndexPosting,
  type SearchIndexRecord,
} from './textbookStorage';

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/** Normalization is search-only; the original textbook text is never modified. */
export function normalizeArabicSearchText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ى]/g, 'ي')
    .replace(/[ة]/g, 'ه')
    .toLocaleLowerCase('ar')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TextbookSearchHit {
  chapterId: string;
  lessonId: string;
  pageNumber: number;
  pageTitle: string;
  excerpt: string;
  matchedText: string;
}

function pageText(page: BookChapterContent['lessons'][number]['pages'][number]): string {
  return [
    page.title,
    ...page.blocks.flatMap((block) => [
      block.text ?? '',
      block.label ?? '',
      ...(block.items ?? []),
      ...(block.headers ?? []),
      ...(block.rows ?? []).flat(),
      block.صدر ?? '',
      block.عجز ?? '',
      block.alt ?? '',
      block.description ?? '',
      block.caption ?? '',
      block.latex ?? '',
    ]),
  ].filter(Boolean).join(' ');
}

function tokensOf(value: string): string[] {
  return [...new Set(normalizeArabicSearchText(value).split(' ').filter((token) => token.length > 0))];
}

/** Builds a token-to-page inverted index from structured chapter data. */
export function buildBookSearchIndex(
  bookId: string,
  version: number,
  chapters: BookChapterContent[],
): SearchIndexRecord {
  const terms: Record<string, SearchIndexPosting[]> = {};
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      for (let pageIndex = 0; pageIndex < lesson.pages.length; pageIndex++) {
        const page = lesson.pages[pageIndex];
        const original = [lesson.title, pageText(page)].filter(Boolean).join(' ');
        const tokens = tokensOf(original);
        if (tokens.length === 0) continue;
        const posting: SearchIndexPosting = {
          chapterId: chapter.chapterId,
          lessonId: lesson.id,
          pageNumber: page.pageNumber ?? (lesson.startPage ?? 1) + pageIndex,
          pageTitle: page.title,
          excerpt: original.slice(0, 220),
        };
        for (const token of tokens) (terms[token] ??= []).push(posting);
      }
    }
  }
  return { bookId, version, terms };
}

/** Rebuilds only when missing or when the content version changes. */
export async function ensureBookSearchIndex(
  bookId: string,
  version: number,
  chapters: BookChapterContent[],
): Promise<SearchIndexRecord> {
  const existing = await getSearchIndex(bookId);
  if (existing?.version === version) return existing;
  const rebuilt = buildBookSearchIndex(bookId, version, chapters);
  await saveSearchIndex(rebuilt);
  return rebuilt;
}

/** Search uses the persisted inverted index; it does not rescan page content. */
export async function searchBookIndex(
  bookId: string,
  version: number,
  rawQuery: string,
): Promise<TextbookSearchHit[]> {
  const queryTokens = tokensOf(rawQuery);
  if (queryTokens.length === 0) return [];
  const index = await getSearchIndex(bookId);
  if (!index || index.version !== version) return [];
  const postingLists = queryTokens.map((token) => index.terms[token] ?? []);
  if (postingLists.some((list) => list.length === 0)) return [];

  const byPage = new Map<string, SearchIndexPosting>();
  for (const posting of postingLists[0]) {
    byPage.set(`${posting.chapterId}:${posting.lessonId}:${posting.pageNumber}`, posting);
  }
  for (const list of postingLists.slice(1)) {
    const keys = new Set(list.map((posting) =>
      `${posting.chapterId}:${posting.lessonId}:${posting.pageNumber}`));
    for (const key of byPage.keys()) if (!keys.has(key)) byPage.delete(key);
  }
  return [...byPage.values()].map((posting) => ({
    ...posting,
    matchedText: rawQuery.trim(),
  }));
}

/** Legacy in-memory search retained for compatibility and small fallback books. */
export function searchChapterContent(
  chapter: BookChapterContent,
  rawQuery: string,
): TextbookSearchHit[] {
  const queryTokens = tokensOf(rawQuery);
  if (queryTokens.length === 0) return [];
  const hits: TextbookSearchHit[] = [];
  for (const lesson of chapter.lessons) {
    for (let pageIndex = 0; pageIndex < lesson.pages.length; pageIndex++) {
      const page = lesson.pages[pageIndex];
      const originalText = [lesson.title, pageText(page)].filter(Boolean).join(' ');
      const pageTokens = new Set(tokensOf(originalText));
      if (!queryTokens.every((token) => pageTokens.has(token))) continue;
      const normalized = normalizeArabicSearchText(originalText);
      const matchIndex = normalized.indexOf(queryTokens[0]);
      const start = Math.max(0, Math.min(originalText.length - 1, matchIndex - 65));
      hits.push({
        chapterId: chapter.chapterId,
        lessonId: lesson.id,
        pageNumber: page.pageNumber ?? (lesson.startPage ?? 1) + pageIndex,
        pageTitle: page.title,
        excerpt: originalText.slice(start, Math.min(originalText.length, start + 180)),
        matchedText: rawQuery.trim(),
      });
    }
  }
  return hits;
}


export interface SearchAcrossBooksOptions {
  bookIds?: string[];
  tracks?: Array<'literary' | 'scientific'>;
  limit?: number;
}
export interface SearchAcrossBooksHit extends TextbookSearchHit {
  bookId: string;
  bookTitle: string;
  subject: string;
  tracks: Array<'literary' | 'scientific'>;
}

/** Search persisted indexes across the selected books and/or school tracks. */
export async function searchAcrossBooks(
  rawQuery: string,
  options: SearchAcrossBooksOptions = {},
): Promise<SearchAcrossBooksHit[]> {
  if (tokensOf(rawQuery).length === 0) return [];
  const manifests = await listBookManifests();
  const selectedIds = options.bookIds ? new Set(options.bookIds) : null;
  const selectedTracks = options.tracks ? new Set(options.tracks) : null;
  const selected = manifests.filter((manifest) =>
    (!selectedIds || selectedIds.has(manifest.id)) &&
    (!selectedTracks || manifest.tracks.some((track) => selectedTracks.has(track))));
  const results = await Promise.all(selected.map(async (manifest) => {
    const hits = await searchBookIndex(manifest.id, manifest.version, rawQuery);
    return hits.map((hit) => ({
      ...hit,
      bookId: manifest.id,
      bookTitle: manifest.title,
      subject: manifest.subject,
      tracks: manifest.tracks,
    }));
  }));
  return results.flat()
    .sort((a, b) => a.bookTitle.localeCompare(b.bookTitle, 'ar') || a.pageNumber - b.pageNumber)
    .slice(0, Math.max(1, options.limit ?? 100));
}
