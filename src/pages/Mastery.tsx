import { useMemo, type ReactNode } from 'react';
import { ArrowRight, BookOpenCheck, Brain, CalendarClock, CircleHelp, Sparkles, Target } from 'lucide-react';
import { useApp } from '../store';
import { Empty, PageTitle } from '../components/ui';
import { buildMasteryOverview } from '../lib/mastery';
import { toDateKey } from '../lib/utils';

const STATUS: Record<string, { label: string; className: string }> = {
  'needs-review': { label: 'تحتاج إلى تقوية', className: 'text-bad' },
  insufficient: { label: 'بيانات غير كافية', className: 'text-muted' },
  progressing: { label: 'في طور الإتقان', className: 'text-accent' },
  strong: { label: 'أداء قوي', className: 'text-ok' },
};

export default function Mastery() {
  const subjects = useApp((state) => state.subjects);
  const attempts = useApp((state) => state.attempts);
  const questions = useApp((state) => state.questions);
  const lessons = useApp((state) => state.lessons);
  const cards = useApp((state) => state.cards);
  const overview = useMemo(
    () => buildMasteryOverview({ subjects, attempts, questions, lessons, cards, today: toDateKey() }),
    [subjects, attempts, questions, lessons, cards],
  );

  const askDalil = () => {
    const weak = overview.weakTopics.map((topic) => `- ${topic.subjectName} / ${topic.unit}: دقة ${topic.accuracy}% من ${topic.total} أسئلة مختلفة`).join('\n');
    const subjectSummary = overview.subjects.map((subject) =>
      `- ${subject.subjectName}: ${subject.accuracy === null ? 'بيانات غير كافية' : subject.accuracy + '% دقة من ' + subject.questionsAnswered + ' أسئلة مختلفة'}، ${subject.attempts} محاولات مسجلة، ${subject.cardsDue} بطاقة مستحقة، ${subject.lessonProgress === null ? 'لم تُسجل دروس' : subject.lessonProgress + '% من الدروس منجزة'}`,
    ).join('\n');
    const prompt = `حلّل بيانات تقدمي الدراسية التالية، ولا تستنتج شيئاً خارجها. ضع خطة علاج قصيرة مرتبة حسب الأولوية، واقترح شرحاً وتمارين وبطاقات مراجعة للموضوعات الضعيفة. اذكر بوضوح أين البيانات غير كافية.\n\nالموضوعات التي تحتاج إلى مراجعة:\n${weak || 'لا توجد موضوعات ضعيفة مثبتة حالياً.'}\n\nملخص المواد:\n${subjectSummary || 'لا توجد مواد مسجلة.'}\n\nإجمالي المحاولات المسجلة: ${overview.attemptsTotal}، الصحيحة في سجل المحاولات: ${overview.correctTotal}، البطاقات المستحقة: ${overview.cardsDue}، الدروس المنجزة: ${overview.lessonsDone} من ${overview.lessonsTotal}.`;
    try { localStorage.setItem('masar-assistant-prefill', prompt); } catch { /* يمكن إدخال الطلب يدوياً */ }
    window.location.hash = '#/assistant?from=mastery';
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageTitle title="خريطة إتقان الدروس" subtitle="صورة مبنية على إجاباتك وبطاقاتك والدروس التي سجلت إنجازها." action={<a href="#/assistant?from=mastery" onClick={(event) => { event.preventDefault(); askDalil(); }} className="btn btn-primary"><Brain size={16} /> اسأل دليل</a>} />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="محاولات مسجلة" value={overview.attemptsTotal} icon={<CircleHelp size={17} />} />
        <Metric label="إجابات صحيحة مسجلة" value={overview.correctTotal} icon={<Target size={17} />} />
        <Metric label="بطاقات مستحقة" value={overview.cardsDue} icon={<CalendarClock size={17} />} />
        <Metric label="دروس منجزة" value={`${overview.lessonsDone}/${overview.lessonsTotal}`} icon={<BookOpenCheck size={17} />} />
      </section>

      <section className="card space-y-3">
        <div><h2 className="font-bold">مستوى كل مادة</h2><p className="mt-1 text-xs text-muted">تُحسب الدقة من أحدث إجابة لكل سؤال مختلف، ولا نعرض نسبة قبل توفر 3 أسئلة مختلفة على الأقل.</p></div>
        {overview.subjects.length === 0 ? <Empty>أضف موادك من صفحة البكالوريا أو ابدأ بإجابة أسئلة لتظهر خريطة تقدمك.</Empty> : (
          <ul className="space-y-3">
            {overview.subjects.map((subject) => (
              <li key={subject.subjectId} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{subject.subjectName}</span>
                  <span className={`text-xs font-bold ${STATUS[subject.status].className}`}>{STATUS[subject.status].label}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted">
                  <span>{subject.accuracy === null ? 'لم تتوفر 3 أسئلة مختلفة بعد' : `الدقة: ${subject.accuracy}% (${subject.correct}/${subject.questionsAnswered} سؤال مختلف)`}</span>
                  <span>{subject.lessonProgress === null ? 'لا يوجد تتبع للدروس' : `إنجاز الدروس: ${subject.lessonProgress}%`}</span>
                </div>
                {subject.accuracy !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-line/60"><div className="h-full rounded-full" style={{ width: subject.accuracy + '%', backgroundColor: subject.color }} /></div>}
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted"><span>{subject.cardsTotal} بطاقة</span><span>•</span><span>{subject.cardsDue} مستحقة للمراجعة</span><span>•</span><span>{subject.lessonsDone}/{subject.lessonsTotal} درس</span></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3">
        <div><h2 className="font-bold">موضوعات تحتاج إلى تقوية</h2><p className="mt-1 text-xs text-muted">تظهر بعد 3 أسئلة مختلفة على الأقل في الوحدة نفسها، اعتماداً على أحدث إجابة لكل سؤال، وعندما تقل الدقة عن 65%.</p></div>
        {overview.weakTopics.length === 0 ? <Empty>لا توجد حالياً موضوعات ضعيفة مثبتة بالبيانات. تابع حل الأسئلة؛ عدم ظهور موضوع هنا لا يعني أنك أتقنت كل الدروس.</Empty> : (
          <ul className="space-y-2">{overview.weakTopics.map((topic) => (
            <li key={topic.subjectId + ':' + topic.unit} className="rounded-xl border border-bad/25 bg-bad/5 p-3">
              <div className="flex items-center justify-between gap-2"><span className="font-semibold">{topic.unit}</span><span className="font-bold text-bad">{topic.accuracy}%</span></div>
              <p className="mt-1 text-xs text-muted">{topic.subjectName} · {topic.correct} صحيحة من {topic.total} أسئلة مختلفة</p>
              <div className="mt-2 flex flex-wrap gap-2"><a className="btn btn-secondary !py-1.5 text-xs" href="#/quiz">تدرّب بأسئلة</a><a className="btn btn-secondary !py-1.5 text-xs" href="#/cards">راجع البطاقات</a></div>
            </li>
          ))}</ul>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">الخطوة التالية</h2>
        <p className="text-sm text-muted">استخدم دليل لتحويل نتائجك إلى خطة مراجعة: شرح للمفهوم، مثال محلول، مسائل مشابهة، ثم بطاقات واختبار قصير.</p>
        <button type="button" className="btn btn-primary w-full" onClick={askDalil}><Sparkles size={16} /> أنشئ خطة علاج مع دليل</button>
        <a href="#/cards" className="btn btn-secondary w-full">فتح البطاقات التعليمية <ArrowRight size={15} /></a>
      </section>

      <p className="text-[11px] text-muted">هذه خريطة وصفية وليست درجة علمية أو تشخيصاً لمستواك. تعتمد فقط على البيانات المسجلة داخل التطبيق، وقد لا تشمل الدروس التي درستها خارج أدوات الاختبار.</p>
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: string | number; icon: ReactNode }) {
  return <div className="card !p-3"><div className="flex items-center gap-2 text-muted">{icon}<span className="text-xs">{label}</span></div><p className="mt-2 text-2xl font-extrabold">{value}</p></div>;
}
