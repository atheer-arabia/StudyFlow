import { useMemo, useState } from 'react';
import { AlertTriangle, Building2, ExternalLink, GraduationCap, Search, ShieldAlert } from 'lucide-react';
import { PageTitle } from '../components/ui';
import seed from '../data/syrian-university-guide.seed.json';

type Institution = (typeof seed.records)[number];
type Filter = 'all' | 'public_university' | 'private_university' | 'higher_institute' | 'technical_institute' | 'specialized_college';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'public_university', label: 'حكومية' },
  { value: 'private_university', label: 'خاصة' },
  { value: 'higher_institute', label: 'معاهد عليا' },
  { value: 'technical_institute', label: 'معاهد تقانية' },
  { value: 'specialized_college', label: 'كليات متخصصة' },
];

const TYPE_LABEL: Record<Institution['institutionType'], string> = {
  public_university: 'جامعة حكومية',
  private_university: 'جامعة خاصة',
  higher_institute: 'معهد عالٍ',
  technical_institute: 'معهد تقاني',
  specialized_college: 'كلية متخصصة',
};

export default function UniversityGuide() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [governorate, setGovernorate] = useState('all');
  const [literaryTotal, setLiteraryTotal] = useState('');
  const parsedLiteraryTotal = literaryTotal.trim() === '' ? null : Number(literaryTotal);
  const literaryTotalValid = parsedLiteraryTotal !== null && Number.isFinite(parsedLiteraryTotal) && parsedLiteraryTotal >= 0 && parsedLiteraryTotal <= 2200;
  const literaryPercentage = literaryTotalValid ? (parsedLiteraryTotal! / 2200) * 100 : null;

  const governorates = useMemo(
    () => Array.from(new Set(seed.records.map((item) => item.governorate))).sort((a, b) => a.localeCompare(b, 'ar')),
    [],
  );

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('ar');
    return seed.records.filter((item) => {
      const matchesType = filter === 'all' || item.institutionType === filter;
      const matchesGovernorate = governorate === 'all' || item.governorate === governorate;
      const matchesQuery = !normalized || (item.name + ' ' + item.governorate).toLocaleLowerCase('ar').includes(normalized);
      return matchesType && matchesGovernorate && matchesQuery;
    });
  }, [filter, governorate, query]);

  const verifiedThresholds = seed.admissionThresholds.filter((item) => item.verifiedFromVisualPdf);

  const counts = useMemo(() => ({
    public: seed.records.filter((item) => item.institutionType === 'public_university').length,
    private: seed.records.filter((item) => item.institutionType === 'private_university').length,
    institutes: seed.records.filter((item) => item.institutionType === 'higher_institute').length,
    technical: seed.records.filter((item) => item.institutionType === 'technical_institute').length,
    colleges: seed.records.filter((item) => item.institutionType === 'specialized_college').length,
  }), []);

  return (
    <div className="mx-auto max-w-5xl space-y-5" dir="rtl">
      <PageTitle
        title="المرشد الجامعي السوري"
        subtitle="دليل أولي للجامعات والمعاهد والكليات المتخصصة السورية، مع فصل بيانات المؤسسات عن بيانات الاختصاصات والمفاضلات."
      />

      <section className="rounded-3xl border border-accent/20 bg-gradient-to-l from-accent/15 via-card to-accent2/10 p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="feature-icon feature-icon-blue"><GraduationCap size={25} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-black">خطوتك الأولى نحو الجامعة</h2>
            <p className="mt-2 text-sm leading-7 text-muted">ابحث عن مؤسسة تعليم عالٍ حسب الاسم أو المحافظة، ثم انتقل لاحقاً إلى الاختصاصات وشروط القبول والمفاضلات الموثقة.</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-2xl border border-line/70 bg-card/70 p-3 text-center"><strong className="block text-2xl">{counts.public}</strong><span className="text-[11px] text-muted">حكومية</span></div>
          <div className="rounded-2xl border border-line/70 bg-card/70 p-3 text-center"><strong className="block text-2xl">{counts.private}</strong><span className="text-[11px] text-muted">خاصة</span></div>
          <div className="rounded-2xl border border-line/70 bg-card/70 p-3 text-center"><strong className="block text-2xl">{counts.institutes}</strong><span className="text-[11px] text-muted">معاهد عليا</span></div>
          <div className="rounded-2xl border border-line/70 bg-card/70 p-3 text-center"><strong className="block text-2xl">{counts.technical}</strong><span className="text-[11px] text-muted">معاهد تقانية</span></div>
          <div className="rounded-2xl border border-line/70 bg-card/70 p-3 text-center"><strong className="block text-2xl">{counts.colleges}</strong><span className="text-[11px] text-muted">كليات متخصصة</span></div>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4" role="note">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 shrink-0 text-amber-500" size={19} />
          <div>
            <h2 className="text-sm font-bold">تنبيه بشأن حداثة بيانات المؤسسات</h2>
            <p className="mt-1 text-xs leading-6 text-muted">القائمة المعروضة منقولة من تعميم وزارة التعليم العالي رقم 110/س و المؤرخ 11 شباط 2025. لم تكتمل بعد مطابقة كل مؤسسة مع قرارات الوزارة اللاحقة حتى 30 تشرين الثاني 2026؛ لذلك لا تعرض هذه الصفحة صفة اعتماد حالي نهائي، ولا تستخدم القائمة وحدها لاتخاذ قرار التسجيل.</p>
            <a className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent underline" href="https://tss-est.net/mohe/img/uploads1/circulars_pdf_250910012552_41.pdf" target="_blank" rel="noreferrer">فتح التعميم الوزاري الأصلي <ExternalLink size={13} /></a>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" size={18} />
          <input className="input pr-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الجامعة أو المحافظة..." aria-label="البحث في الجامعات والمعاهد" />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="نوع المؤسسة">
          {FILTERS.map((item) => (
            <button key={item.value} type="button" onClick={() => setFilter(item.value)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${filter === item.value ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:border-accent/50'}`} aria-pressed={filter === item.value}>{item.label}</button>
          ))}
          <select className="input min-w-32 flex-1" value={governorate} onChange={(event) => setGovernorate(event.target.value)} aria-label="تصفية حسب المحافظة">
            <option value="all">كل المحافظات</option>
            {governorates.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </section>

      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">المؤسسات المدرجة في التعميم</h2>
        <span className="text-xs text-muted">{filtered.length} نتيجة</span>
      </div>

      {filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item) => (
            <article key={item.id} className="card flex items-start gap-3 !p-4">
              <span className="feature-icon feature-icon-blue mt-0.5"><Building2 size={20} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold leading-6">{item.name}</h3>
                <p className="mt-1 text-xs text-muted">{TYPE_LABEL[item.institutionType]} · {item.governorate}</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-600"><ShieldAlert size={12} /> يحتاج إعادة تحقق من الوضع الحالي</span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">لا توجد مؤسسات مطابقة. جرّب تغيير البحث أو عوامل التصفية.</div>
      )}

      <section className="card space-y-3 !p-4">
        <h2 className="font-bold">تحويل المجموع الأدبي إلى نسبة مئوية</h2>
        <p className="text-xs leading-6 text-muted">وفق إعلان الوزارة رقم 3 لعام 2026، يُحسب المجموع التفاضلي من 2200 بعد حذف علامة اللغة الأجنبية الأدنى، ثم يُحوّل إلى معدل مئوي. أدخل المجموع بعد تطبيق الحذف؛ هذه الأداة تحوّل المجموع فقط ولا تتنبأ بالقبول.</p>
        <label className="block text-xs font-semibold" htmlFor="literary-total">المجموع التفاضلي بعد حذف اللغة الأجنبية الأدنى (من 2200)</label>
        <input id="literary-total" className="input" type="number" min="0" max="2200" step="0.01" inputMode="decimal" value={literaryTotal} onChange={(event) => setLiteraryTotal(event.target.value)} placeholder="مثال: 1650" />
        {literaryTotal.trim() !== '' && !literaryTotalValid && <p className="text-xs text-red-500">أدخل رقمًا بين 0 و2200.</p>}
        {literaryPercentage !== null && <div className="rounded-xl border border-line bg-card/60 p-3"><span className="text-xs text-muted">النسبة المئوية المحسوبة</span><strong className="mt-1 block text-2xl tabular-nums">{literaryPercentage.toFixed(2)}%</strong></div>}
        <p className="text-[11px] leading-5 text-muted">يجب استخدام علامة اللغة الأجنبية الأعلى للتفاضل في أقسام اللغات، وقد تفرض رغبات أخرى علامات اختصاصية أو اختبارات مسبقة. لا تُعد النسبة وحدها إثباتًا للأهلية أو القبول.</p>
      </section>

      <section className="card space-y-3 !p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">حدود قبول مختارة — الفرع الأدبي 2026–2027</h2>
          <span className="chip">{verifiedThresholds.length} سجلات مدققة</span>
        </div>
        <p className="text-xs leading-6 text-muted">هذه الصفوف نُقلت يدويًا من الصفحة الرابعة في إعلان رقم 4. تعرض الحدود الدنيا المعلنة للمفاضلة العامة والموازي ومفاضلة الهيئة التدريسية عند وجودها؛ لا تعني ضمان القبول، ولا تشمل كل الاختصاصات بعد.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-right text-xs">
            <thead><tr className="border-b border-line text-muted"><th className="p-2">الاختصاص</th><th className="p-2">المدينة</th><th className="p-2">عام</th><th className="p-2">موازي</th><th className="p-2">هيئة تدريسية</th></tr></thead>
            <tbody>
              {verifiedThresholds.map((item) => <tr key={item.id} className="border-b border-line/70"><td className="p-2 font-medium">{item.programName}</td><td className="p-2">{item.city}</td><td className="p-2 tabular-nums">{item.minimumPercent}%</td><td className="p-2 tabular-nums">{item.parallelMinimumPercent}%</td><td className="p-2 tabular-nums">{item.teachingStaffMinimumPercent}%</td></tr>)}
            </tbody>
          </table>
        </div>
        <a className="text-xs font-semibold text-accent underline" href="https://uni.sy/uploads/pdf/2027/uni.sy-ad4.pdf" target="_blank" rel="noreferrer">مراجعة إعلان رقم 4 — الصفحة الرابعة</a>
      </section>

      <section className="card space-y-2 !p-4">
        <h2 className="font-bold">المفاضلة 2026–2027</h2>
        <p className="text-xs leading-6 text-muted">صدرت إعلانات المفاضلة العامة للعام 2026–2027، ومنها إعلان مستقل للفرع الأدبي وإعلان للجامعات الخاصة. يجري تجهيز استخراج الجداول وربط كل حد قبول بنوع المفاضلة والفرع والسنة؛ لا تُعرض أرقام قبول غير مدققة في هذه المرحلة.</p>
        <div className="flex flex-wrap gap-3 text-xs">
          <a className="font-semibold text-accent underline" href="https://t.me/s/SyMOHEASR/13291" target="_blank" rel="noreferrer">إعلانات الوزارة على تلغرام</a>
          <a className="font-semibold text-accent underline" href="https://mohe.gov.sy" target="_blank" rel="noreferrer">موقع وزارة التعليم العالي <ExternalLink size={12} className="inline" /></a>
        </div>
      </section>
    </div>
  );
}
