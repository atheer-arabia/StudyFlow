import type { BookChapterContent } from './textbookContent';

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

export function searchChapterContent(
  chapter: BookChapterContent,
  rawQuery: string,
): TextbookSearchHit[] {
  const query = normalizeArabicSearchText(rawQuery);
  if (!query) return [];
  const hits: TextbookSearchHit[] = [];
  for (const lesson of chapter.lessons) {
    for (const page of lesson.pages) {
      const originalText = [
        page.title,
        ...page.blocks.flatMap((block) => [block.text ?? '', ...(block.items ?? []), ...(block.headers ?? []), ...(block.rows ?? []).flat()]),
      ].filter(Boolean).join(' ');
      const normalized = normalizeArabicSearchText(originalText);
      const matchIndex = normalized.indexOf(query);
      if (matchIndex < 0) continue;
      const start = Math.max(0, matchIndex - 65);
      const excerpt = originalText.slice(start, Math.min(originalText.length, start + 180));
      hits.push({
        chapterId: chapter.chapterId,
        lessonId: lesson.id,
        pageNumber: page.pageNumber ?? lesson.startPage ?? 1,
        pageTitle: page.title,
        excerpt,
        matchedText: rawQuery.trim(),
      });
    }
  }
  return hits;
}
