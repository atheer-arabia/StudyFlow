import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, ExternalLink, FileText, Plus, Trash2 } from 'lucide-react';
import TextbookReader from '../components/TextbookReader';
import { VERIFIED_TEXTBOOKS, type BookManifest, type InAppTextbook } from '../lib/textbookContent';
import { listBookChapters, listBookManifests } from '../lib/textbookStorage';
import { ensureBookSearchIndex, searchAcrossBooks, type SearchAcrossBooksHit } from '../lib/textbookSearch';
import { useApp } from '../store';
import { Empty, PageTitle, SubjectSelect } from '../components/ui';
import PdfReader from '../components/PdfReader';

const MAX_MB = 200;

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export default function Library() {
  const books = useApp((s) => s.books);
  const subjects = useApp((s) => s.subjects);
  const addBook = useApp((s) => s.addBook);
  const removeBook = useApp((s) => s.removeBook);
  const getBookBlob = useApp((s) => s.getBookBlob);

  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [activeTextbook, setActiveTextbook] = useState<InAppTextbook | null>(null);
  const [officialManifests, setOfficialManifests] = useState<BookManifest[]>([]);
  const [manifestLoading, setManifestLoading] = useState(true);
  const [officialSearch, setOfficialSearch] = useState('');
  const [officialTrack, setOfficialTrack] = useState<'all' | 'literary' | 'scientific'>('all');
  const [officialBookId, setOfficialBookId] = useState('all');
  const [officialSearchResults, setOfficialSearchResults] = useState<SearchAcrossBooksHit[]>([]);
  const [officialSearchBusy, setOfficialSearchBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [lesson, setLesson] = useState('');
  const [filter, setFilter] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [activePdf, setActivePdf] = useState<{ title: string; blob: Blob } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    listBookManifests().then((items) => {
      if (!cancelled) setOfficialManifests(items);
    }).catch(() => {
      if (!cancelled) setOfficialManifests([]);
    }).finally(() => {
      if (!cancelled) setManifestLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const grouped = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ar');
    const list = books.filter((b) => {
      const matchesSubject = filter === 'all' || b.subjectId === filter;
      const haystack = `${b.title} ${b.unit ?? ''} ${b.lesson ?? ''}`.toLocaleLowerCase('ar');
      return matchesSubject && (!query || haystack.includes(query));
    });
    const bySubject = new Map<number | null, Map<string, typeof books>>();
    for (const b of list) {
      const units = bySubject.get(b.subjectId) ?? new Map<string, typeof books>();
      const key = b.unit || 'بدون وحدة';
      units.set(key, [...(units.get(key) ?? []), b]);
      bySubject.set(b.subjectId, units);
    }
    return [...bySubject.entries()];
  }, [books, filter, search]);

  const nameOf = (id: number | null) => subjects.find((s) => s.id === id)?.name ?? 'بدون مادة';
  const runOfficialSearch = async () => {
    const query = officialSearch.trim();
    if (!query) {
      setOfficialSearchResults([]);
      return;
    }
    setOfficialSearchBusy(true);
    try {
      const selected = officialManifests.filter((manifest) =>
        (officialBookId === 'all' || manifest.id === officialBookId) &&
        (officialTrack === 'all' || manifest.tracks.includes(officialTrack)));
      await Promise.all(selected.map(async (manifest) => {
        const chapters = await listBookChapters(manifest.id);
        if (chapters.length > 0) await ensureBookSearchIndex(manifest.id, manifest.version, chapters);
      }));
      const results = await searchAcrossBooks(query, {
        bookIds: officialBookId === 'all' ? undefined : [officialBookId],
        tracks: officialTrack === 'all' ? undefined : [officialTrack],
        limit: 100,
      });
      setOfficialSearchResults(results);
    } catch {
      setMessage({ kind: 'err', text: 'تعذّر إكمال البحث في فهارس الكتب المحلية.' });
    } finally {
      setOfficialSearchBusy(false);
    }
  };

  const openManifestBook = async (manifest: BookManifest) => {
    setBusy(true);
    try {
      const storedChapters = await listBookChapters(manifest.id);
      if (storedChapters.length === 0) {
        setMessage({ kind: 'err', text: 'بيانات فصول هذا الكتاب غير موجودة على الجهاز بعد.' });
        return;
      }
      await ensureBookSearchIndex(manifest.id, manifest.version, storedChapters);
      const chapters = manifest.toc.map((tocChapter) => {
        const content = storedChapters.find((chapter) => chapter.chapterId === tocChapter.id);
        return {
          id: tocChapter.id,
          title: tocChapter.title,
          startPage: tocChapter.startPage,
          endPage: tocChapter.endPage,
          lessons: content?.lessons ?? [],
        };
      });
      const textbook: InAppTextbook = {
        id: manifest.id,
        title: manifest.title,
        subject: manifest.subject,
        branch: manifest.tracks.length > 1 ? 'both' : manifest.tracks[0],
        approvalYear: '2026–2027',
        printYear: manifest.printYear ?? 'غير محددة',
        sourceUrl: manifest.sourceUrl,
        verificationNote: manifest.verificationNote,
        contentVersion: manifest.version,
        chapters,
      };
      setActiveTextbook(textbook);
    } catch {
      setMessage({ kind: 'err', text: 'تعذّر تجهيز الكتاب من التخزين المحلي.' });
    } finally {
      setBusy(false);
    }
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setBusy(true);
    let added = 0;
    const errors: string[] = [];
    for (const f of files) {
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      if (!isPdf) errors.push(`«${f.name}» ليس ملفًا بصيغة PDF`);
      else if (f.size > MAX_MB * 1024 * 1024) errors.push(`حجم الملف «${f.name}» يتجاوز ${MAX_MB} م.ب`);
      else {
        try {
          await addBook(f, { subjectId, title: files.length === 1 ? title : '', unit, lesson });
          added++;
        } catch {
          errors.push(`تعذّر حفظ الملف «${f.name}»؛ ربما تكون مساحة التخزين ممتلئة.`);
        }
      }
    }
    setBusy(false);
    if (added > 0) {
      setTitle('');
      setLesson('');
    }
    setMessage(
      errors.length > 0
        ? { kind: 'err', text: errors.join(' — ') }
        : { kind: 'ok', text: `تمت إضافة ${added} كتاب` },
    );
  };

  const open = async (id: number, bookTitle: string) => {
    try {
      const blob = await getBookBlob(id);
      if (!blob || blob.size === 0) {
        setMessage({ kind: 'err', text: 'ملف الكتاب غير موجود أو فارغ. أعد إضافته إلى المكتبة.' });
        return;
      }
      setActivePdf({ title: bookTitle, blob: new Blob([blob], { type: 'application/pdf' }) });
    } catch {
      setMessage({ kind: 'err', text: 'تعذّر تحميل الكتاب من التخزين المحلي. تحقق من مساحة الجهاز ثم أعد المحاولة.' });
    }
  };

  const confirmRemove = (id: number, t: string) => {
    if (window.confirm(`حذف «${t}» من المكتبة؟`)) void removeBook(id);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    fileRef.current?.click();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageTitle title="مكتبة الكتب المدرسية" subtitle="كتبك الدراسية داخل مسار، بواجهة قراءة مدمجة تعمل دون اتصال" />

      {activeTextbook ? (
        <TextbookReader book={activeTextbook} onClose={() => setActiveTextbook(null)} />
      ) : (
        <>
          <section className="card space-y-3">
            <div>
              <h2 className="font-bold">كتب البكالوريا المدمجة · 2026–2027</h2>
              <p className="mt-1 text-sm leading-6 text-muted">تُقرأ كتب الفرعين العلمي والأدبي داخل مسار عبر فهرس وفصول ودروس وصفحات، دون تنزيل ملفات PDF أو فتحها خارج التطبيق. يُحفظ المحتوى المنظم محلياً ليعمل دون اتصال.</p>
              <p className="mt-2 text-xs leading-5 text-muted">قد تكون سنة الطباعة أقدم من سنة الاعتماد. يُستبعد الروسي والكردي والتربية الدينية المسيحية، والكيمياء ضمن العلمي فقط.</p>
            </div>
            {officialManifests.length > 0 && (
              <div className="space-y-2 rounded-xl border border-line/70 p-3">
                <h3 className="text-sm font-semibold">بحث داخل كتب البكالوريا</h3>
                <input className="input" value={officialSearch} onChange={(event) => setOfficialSearch(event.target.value)}
                  placeholder="اكتب كلمة أو عبارة للبحث في الكتب…" aria-label="البحث في كتب البكالوريا" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select className="input" value={officialTrack} onChange={(event) => {
                    setOfficialTrack(event.target.value as 'all' | 'literary' | 'scientific');
                    setOfficialBookId('all');
                  }} aria-label="تصفية البحث حسب الفرع">
                    <option value="all">كل الفروع</option>
                    <option value="literary">الفرع الأدبي</option>
                    <option value="scientific">الفرع العلمي</option>
                  </select>
                  <select className="input" value={officialBookId} onChange={(event) => setOfficialBookId(event.target.value)}
                    aria-label="تصفية البحث حسب الكتاب">
                    <option value="all">كل الكتب المطابقة للفرع</option>
                    {officialManifests.filter((manifest) =>
                      officialTrack === 'all' || manifest.tracks.includes(officialTrack))
                      .map((manifest) => <option key={manifest.id} value={manifest.id}>{manifest.title}</option>)}
                  </select>
                </div>
                <button type="button" className="btn btn-primary w-full" disabled={officialSearchBusy || !officialSearch.trim()}
                  onClick={() => void runOfficialSearch()}>
                  {officialSearchBusy ? 'جارٍ البحث في الفهارس…' : 'بحث'}
                </button>
                {officialSearchResults.length > 0 ? (
                  <ul className="space-y-2">
                    {officialSearchResults.map((hit) => {
                      const manifest = officialManifests.find((item) => item.id === hit.bookId);
                      return (
                        <li key={`${hit.bookId}:${hit.chapterId}:${hit.lessonId}:${hit.pageNumber}`}
                          className="rounded-lg border border-line/60 bg-base/40 p-2">
                          <p className="text-xs text-muted">{hit.bookTitle} · {hit.subject} · صفحة {hit.pageNumber}</p>
                          <p className="text-sm font-medium">{hit.pageTitle || hit.excerpt}</p>
                          <p className="mt-1 text-xs text-muted">{hit.excerpt}</p>
                          {manifest && <button type="button" className="mt-2 text-xs text-accent"
                            onClick={() => void openManifestBook(manifest)}>فتح الكتاب</button>}
                        </li>
                      );
                    })}
                  </ul>
                ) : officialSearch.trim() && !officialSearchBusy ? (
                  <p className="text-xs text-muted">لا توجد نتائج مطابقة في الكتب المفهرسة لهذا الاختيار.</p>
                ) : null}
              </div>
            )}
            {manifestLoading ? (
              <p className="text-sm text-muted">جارٍ تحميل فهرس الكتب المحفوظة…</p>
            ) : officialManifests.length > 0 ? (
              <div className="space-y-2">
                {officialManifests.map((manifest) => (
                  <button key={manifest.id} type="button" onClick={() => void openManifestBook(manifest)}
                    disabled={busy}
                    className="flex w-full items-center gap-3 rounded-xl border border-line/70 bg-base/40 p-3 text-right transition hover:border-accent/50 disabled:opacity-50">
                    <BookOpen className="shrink-0 text-accent" size={21} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{manifest.title}</span>
                      <span className="block text-xs text-muted">{manifest.subject} · {manifest.tracks.length > 1 ? 'مشترك' : manifest.tracks[0] === 'literary' ? 'أدبي' : 'علمي'} · {manifest.academicYear} · {manifest.totalPages} صفحة</span>
                    </span>
                    <span className="text-xs text-accent">قراءة</span>
                  </button>
                ))}
              </div>
            ) : VERIFIED_TEXTBOOKS.length > 0 ? (
              <div className="space-y-2">
                {VERIFIED_TEXTBOOKS.map((book) => (
                  <button key={book.id} type="button" onClick={() => setActiveTextbook(book)}
                    className="flex w-full items-center gap-3 rounded-xl border border-line/70 bg-base/40 p-3 text-right transition hover:border-accent/50">
                    <BookOpen className="shrink-0 text-accent" size={21} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{book.title}</span>
                      <span className="block text-xs text-muted">{book.subject} · {book.branch === 'both' ? 'مشترك' : book.branch === 'literary' ? 'أدبي' : 'علمي'} · طبعة {book.printYear}</span>
                    </span>
                    <span className="text-xs text-accent">قراءة</span>
                  </button>
                ))}
              </div>
            ) : (
              <Empty>لا توجد بيانات فهرس كتب محفوظة أو كتب معتمدة منشورة بعد. ستظهر الكتب هنا بعد التحقق من النسخة الرسمية وتحويل محتواها إلى صيغة مسار الداخلية.</Empty>
            )}
          </section>
      <form onSubmit={submit} className="card space-y-3">
        <h2 className="font-bold">ملفات PDF الشخصية</h2>
        <p className="text-sm leading-6 text-muted">هذا القسم اختياري لملفاتك الخاصة فقط، وهو منفصل عن كتب المنهاج الرسمية التي ستُقرأ داخل مسار.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="lib-subject">المادة</label>
            <SubjectSelect id="lib-subject" value={subjectId} onChange={setSubjectId} />
          </div>
          <div>
            <label className="label" htmlFor="lib-title">عنوان الكتاب (اختياري)</label>
            <input id="lib-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="lib-unit">الوحدة</label>
            <input id="lib-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={60} />
          </div>
          <div>
            <label className="label" htmlFor="lib-lesson">الدرس</label>
            <input id="lib-lesson" className="input" value={lesson} onChange={(e) => setLesson(e.target.value)} maxLength={60} />
          </div>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          <Plus size={16} /> {busy ? 'جارٍ الحفظ…' : 'اختيار ملفات PDF'}
        </button>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={pick} />
        {message && <p role="status" className={`text-sm ${message.kind === 'ok' ? 'text-ok' : 'text-bad'}`}>{message.text}</p>}
      </form>

      <input
        className="input"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="ابحث باسم الكتاب أو المادة أو الوحدة أو الدرس…"
        aria-label="البحث في مكتبة الكتب"
      />

      <select
        className="input"
        aria-label="تصفية الكتب المحفوظة حسب المادة"
        value={filter}
        onChange={(e) => setFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
      >
        <option value="all">كل المواد ({books.length})</option>
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>{s.name} ({books.filter((b) => b.subjectId === s.id).length})</option>
        ))}
      </select>

      {grouped.length === 0 ? (
        <Empty>{books.length === 0 ? 'لا توجد كتب مدمجة منشورة بعد. ستظهر هنا مواد المنهاج المعتمدة عند اكتمال التحقق وتجهيز محتواها لقارئ مسار.' : 'لا توجد نتائج مطابقة لبحثك أو للمادة المحددة.'}</Empty>
      ) : (
        grouped.map(([sid, units]) => (
          <section key={String(sid)} className="card space-y-3">
            <h2 className="font-bold">{nameOf(sid)}</h2>
            {[...units.entries()].map(([u, list]) => (
              <div key={u}>
                <p className="mb-1.5 text-xs font-medium text-muted">{u}</p>
                <ul className="space-y-2">
                  {list.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 rounded-xl border border-line/70 bg-base/40 p-3">
                      <FileText className="shrink-0 text-accent" size={20} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.title}</p>
                        <p className="truncate text-xs text-muted">{b.lesson ? `${b.lesson} · ` : ''}{formatSize(b.size)}</p>
                      </div>
                      <button type="button" className="btn btn-ghost !px-3 !py-1.5" onClick={() => void open(b.id, b.title)}>
                        <ExternalLink size={15} /> فتح
                      </button>
                      <button type="button" aria-label={`حذف ${b.title}`} onClick={() => confirmRemove(b.id, b.title)} className="rounded-lg p-2 text-muted transition hover:bg-bad/10 hover:text-bad">
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}
        </>
      )}
      {activePdf && <PdfReader file={activePdf.blob} title={activePdf.title} onClose={() => setActivePdf(null)} />}
    </div>
  );
}
