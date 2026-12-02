import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import {
  Bot,
  Phone,
  CalendarCheck,
  Landmark,
  LayoutDashboard,
  MoreHorizontal,
  Moon,
  Settings as SettingsIcon,
  Sun,
  Timer as TimerIcon,
  WifiOff,
  Search,
  X,
  HelpCircle,
  ChevronDown,
  GraduationCap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useApp } from './store';
import type { Branch, Grade } from './db';
import { useHashRoute, type Route } from './lib/route';
import Dashboard from './pages/Dashboard';
import About from './pages/About';
import { AlarmRinger } from './components/Alarms';

const APP_BUILD_CODE = 7;

const VoiceTeacher = lazy(() => import('./components/VoiceTeacher'));
const Planner = lazy(() => import('./pages/Planner'));
const TimerPage = lazy(() => import('./pages/TimerPage'));
const Exams = lazy(() => import('./pages/Exams'));
const Quiz = lazy(() => import('./pages/Quiz'));
const Assistant = lazy(() => import('./pages/Assistant'));
const YouTubeStudy = lazy(() => import('./pages/YouTubeStudy'));
const Stats = lazy(() => import('./pages/Stats'));
const Mastery = lazy(() => import('./pages/Mastery'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const Bac = lazy(() => import('./pages/Bac'));
const Library = lazy(() => import('./pages/Library'));
const Curriculum = lazy(() => import('./pages/Curriculum'));
const Review = lazy(() => import('./pages/Review'));
const Cards = lazy(() => import('./pages/Cards'));
const Simulator = lazy(() => import('./pages/Simulator'));
const Calculator = lazy(() => import('./pages/Calculator'));
const Achievements = lazy(() => import('./pages/Achievements'));
const Reports = lazy(() => import('./pages/Reports'));
const More = lazy(() => import('./pages/More'));
const MindMap = lazy(() => import('./pages/MindMap'));
const Help = lazy(() => import('./pages/Help'));
const Today = lazy(() => import('./pages/Today'));
const University = lazy(() => import('./pages/University'));
const UniversityGuide = lazy(() => import('./pages/UniversityGuide'));
const EducationalScanner = lazy(() => import('./pages/EducationalScanner'));
const ListenLessons = lazy(() => import('./pages/ListenLessons'));
const Medical = lazy(() => import('./pages/Medical'));
const PronunciationCoach = lazy(() => import('./pages/PronunciationCoach'));

type NavItem = { route: Route; label: string; Icon: LucideIcon };

const PAGE_HINTS: Partial<Record<Route, string>> = {
  home: 'هذه الصفحة تجمع ملخص يومك. ابدأ من زر جلسة التركيز أو افتح لوحة يومي الدراسي.',
  plan: 'أضف مهامك وحدد المادة والمدة، ثم تابع إنجازها من هنا.',
  timer: 'اختر التركيز أو الاستراحة، وحدد المادة قبل بدء الجلسة.',
  bac: 'ستجد هنا أدوات وموارد مرتبطة بمرحلة البكالوريا.',
  more: 'كل الأدوات موجودة هنا. استخدم البحث للوصول لأي صفحة بسرعة.',
  library: 'تصفّح كتب المنهاج وافتحها داخل قارئ مسار المدمج.',
  review: 'ابدأ بالعناصر المستحقة وسجّل ما تذكرته لتتحدد المراجعة التالية.',
  cards: 'افتح البطاقة وحاول تذكر الإجابة قبل إظهار الوجه الآخر.',
  stats: 'تعرض الإحصاءات ما سجلته فعلياً من جلسات وإجابات.',
  mastery: 'خريطة إتقان مبنية على إجاباتك وبطاقاتك والدروس المسجلة.',
  assistant: 'اكتب سؤالك أو أرفق ملفاً. إذا فتحت المساعد من صفحة أخرى فسيعرف سياقها.',
  youtube: 'أدخل رابط فيديو، ثم أضف نص الترجمة لتسأل دليل عن محتواه.',
  today: 'هذه لوحة مختصرة تجمع مهامك ومراجعاتك ووقت تركيزك لهذا اليوم.',
  university: 'مساحة مخصصة لتنظيم مقرراتك ومحاضراتك وتكليفاتك وامتحاناتك الجامعية.',
  'university-guide': 'ابحث عن الجامعات والمعاهد السورية وراجع مصادر بياناتها وحالة التحقق منها.',
  scanner: 'حوّل صور الصفحات وملفات PDF إلى نص قابل للبحث والنسخ باستخدام التعرف الضوئي على الحروف.',
  'listen-lessons': 'استمع إلى نصوص دروسك وكتبك بصوت عربي، مع التحكم بالتقدم والسرعة.',
  medical: 'قسم طبي متخصص لطلاب الطب البشري وطب الأسنان والصيدلة والتمريض.',
  pronunciation: 'تدرّب على مخارج الحروف العربية، واستمع إلى النماذج وكرّر بصوتك.'
};

const SEARCH_PAGES: { route: Route; label: string; keywords: string }[] = [
  { route: 'home', label: 'الرئيسية', keywords: 'ملخص تقدم اليوم' },
  { route: 'university', label: 'مساحة طلاب الجامعة', keywords: 'جامعة مقررات محاضرات تكليفات أبحاث معدل تدريب تخرج' },
  { route: 'university-guide', label: 'المرشد الجامعي السوري', keywords: 'دليل الجامعات السورية حكومية خاصة معاهد مفاضلة تخصصات قبول' },
  { route: 'scanner', label: 'الماسح التعليمي الذكي', keywords: 'مسح ضوئي OCR صورة ورقة PDF استخراج نص تصوير صفحات' },
  { route: 'listen-lessons', label: 'الاستماع إلى الدروس', keywords: 'قراءة صوتية استمع للدرس تحويل النص إلى كلام صوت عربي كتب PDF' },
  { route: 'medical', label: 'MASAR MEDICAL', keywords: 'طب بشري أسنان صيدلة تمريض مصطلحات طبية محاضرات سريري' },
  { route: 'pronunciation', label: 'مدرّب مخارج الحروف', keywords: 'النطق مخارج الحروف تدريب صوت قراءة فصحى' }, 
  { route: 'today', label: 'يومي الدراسي', keywords: 'مهام اليوم مراجعات مستحقة وقت التركيز' },
  { route: 'plan', label: 'الخطة', keywords: 'جدول مهام تنظيم أسبوع' },
  { route: 'timer', label: 'المؤقت', keywords: 'تركيز بومودورو استراحة' },
  { route: 'bac', label: 'البكالوريا', keywords: 'فرع مواد بكالوريا' },
  { route: 'curriculum', label: 'خطة إنهاء المنهاج', keywords: 'دروس وحدات إنجاز' },
  { route: 'library', label: 'مكتبة الكتب', keywords: 'كتب المنهاج قراءة كتاب فصول دروس مكتبة PDF ملفات' },
  { route: 'mindmap', label: 'الخرائط الذهنية', keywords: 'أفكار مخطط' },
  { route: 'review', label: 'المراجعة الذكية', keywords: 'تكرار متباعد مستحق' },
  { route: 'cards', label: 'البطاقات التعليمية', keywords: 'حفظ سؤال جواب' },
  { route: 'exams', label: 'الامتحانات', keywords: 'مواعيد امتحان' },
  { route: 'quiz', label: 'بنك الأسئلة والاختبارات', keywords: 'أسئلة تدريب اختبار' },
  { route: 'simulator', label: 'محاكي الامتحان', keywords: 'امتحان تجريبي وقت' },
  { route: 'calc', label: 'حاسبة العلامات', keywords: 'معدل درجات' },
  { route: 'stats', label: 'الإحصاءات', keywords: 'نقاط ضعف دقة تقدم' },
  { route: 'mastery', label: 'خريطة إتقان الدروس', keywords: 'إتقان نقاط ضعف تقدم المواد مراجعة' },
  { route: 'reports', label: 'التقارير', keywords: 'ملخص دراسة' },
  { route: 'achievements', label: 'الإنجازات', keywords: 'أوسمة تحفيز' },
  { route: 'assistant', label: 'دليل', keywords: 'مساعد ذكي شرح سؤال' },
  { route: 'youtube', label: 'فيديوهات YouTube', keywords: 'يوتيوب فيديو ترجمة تفريغ تنزيل تحليل شرح' },
  { route: 'settings', label: 'الإعدادات', keywords: 'صوت مظهر نسخ احتياطي مواد' },
  { route: 'help', label: 'شرح أزرار التطبيق', keywords: 'دليل مساعدة تعليمات' },
];

/** التنقل المختصر؛ جميع الصفحات متاحة من «كل الميزات» */
const NAV: NavItem[] = [
  { route: 'home', label: 'الرئيسية', Icon: LayoutDashboard },
  { route: 'plan', label: 'الخطة', Icon: CalendarCheck },
  { route: 'timer', label: 'المؤقت', Icon: TimerIcon },
  { route: 'bac', label: 'البكالوريا', Icon: Landmark },
  { route: 'more', label: 'كل الميزات', Icon: MoreHorizontal },
];

/** شريط الجوال السفلي: الأهم فقط والباقي في «المزيد» */
const MOBILE_NAV: NavItem[] = [
  { route: 'home', label: 'الرئيسية', Icon: LayoutDashboard },
  { route: 'plan', label: 'الخطة', Icon: CalendarCheck },
  { route: 'timer', label: 'المؤقت', Icon: TimerIcon },
  { route: 'bac', label: 'البكالوريا', Icon: Landmark },
  { route: 'more', label: 'المزيد', Icon: MoreHorizontal },
];

const PAGES: Record<Route, ComponentType<any>> = {
  home: Dashboard,
  plan: Planner,
  timer: TimerPage,
  exams: Exams,
  quiz: Quiz,
  assistant: Assistant,
  youtube: YouTubeStudy,
  stats: Stats,
  mastery: Mastery,
  settings: SettingsPage,
  bac: Bac,
  library: Library,
  mindmap: MindMap,
  curriculum: Curriculum,
  review: Review,
  cards: Cards,
  simulator: Simulator,
  calc: Calculator,
  achievements: Achievements,
  reports: Reports,
  more: More,
  about: About,
  help: Help,
  today: Today,
  university: University,
  'university-guide': UniversityGuide,
  scanner: EducationalScanner,
  'listen-lessons': ListenLessons,
  medical: Medical,
  pronunciation: PronunciationCoach,
};

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export default function App() {
  const init = useApp((s) => s.init);
  const ready = useApp((s) => s.ready);
  const tick = useApp((s) => s.tick);
  const theme = useApp((s) => s.settings.theme);
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [hintVisible, setHintVisible] = useState(false);
  const [dalilCallOpen, setdalilCallOpen] = useState(false);
  const [dalilToolsOpen, setdalilToolsOpen] = useState(false);
  const [updateRequired, setUpdateRequired] = useState(false);
  const route = useHashRoute();
  const online = useOnline();
  const visibleNav = NAV;
  const visibleMobileNav = MOBILE_NAV;
  const searchResults = SEARCH_PAGES.filter((item) => (item.label + ' ' + item.keywords).toLowerCase().includes(searchText.trim().toLowerCase()));

  useEffect(() => {
    setdalilToolsOpen(false);
  }, [route]);

  useEffect(() => {
    try { setHintVisible(Boolean(PAGE_HINTS[route]) && localStorage.getItem('studyflow-hint-' + route) !== '1'); }
    catch { setHintVisible(Boolean(PAGE_HINTS[route])); }
  }, [route]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const checkMinimumBuild = async () => {
      if (!navigator.onLine) return;
      const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
      try {
        const response = await fetch(`${apiBase}/api/version`, { cache: 'no-store' });
        if (!response.ok) return;
        const policy = await response.json() as { minimumBuild?: number };
        setUpdateRequired(Number(policy.minimumBuild || 0) > APP_BUILD_CODE);
      } catch {
        // Preserve offline study access if the version service cannot be reached.
      }
    };

    void checkMinimumBuild();
    window.addEventListener('online', checkMinimumBuild);
    return () => window.removeEventListener('online', checkMinimumBuild);
  }, []);

  useEffect(() => {
    void init();
  }, [init]);

  // مؤقت يعمل حتى عند التنقل بين الصفحات
  useEffect(() => {
    const id = window.setInterval(() => void tick(), 500);
    const onVisible = () => document.visibilityState === 'visible' && void tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [tick]);

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center text-muted" role="status">
        جارٍ التحميل…
      </div>
    );
  }

  if (updateRequired) {
    return (
      <div className="grid min-h-screen place-items-center bg-base px-6 py-10 text-center">
        <section className="w-full max-w-md rounded-3xl border border-line bg-card p-7 shadow-xl" dir="rtl">
          <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-accent/10 text-accent">
            <GraduationCap size={34} />
          </div>
          <h1 className="text-2xl font-black text-main">تحديث مطلوب</h1>
          <p className="mt-3 text-sm leading-7 text-muted">
            هذا الإصدار من MASAR لم يعد معتمداً. ثبّت أحدث إصدار من MASAR للمتابعة.
          </p>
          <p className="mt-4 text-xs text-muted">Build {APP_BUILD_CODE} · ATHEER</p>
        </section>
      </div>
    );
  }

  if (!settings.profileConfirmed) return <FirstRunSetup />;

  const Page = PAGES[route];

  return (
    <div className="app-shell mx-auto flex min-h-screen max-w-6xl flex-col md:flex-row">
      <AlarmRinger />
      {searchOpen && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-3 pt-[12vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-label="البحث عن ميزة" className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-card shadow-2xl">
            <div className="flex items-center gap-2 border-b border-line p-3"><Search size={19} className="text-accent" /><input autoFocus className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="ابحث عن أي صفحة أو ميزة..." value={searchText} onChange={(event) => setSearchText(event.target.value)} /><kbd className="hidden rounded border border-line px-1.5 py-0.5 text-[10px] text-muted sm:inline">ESC</kbd><button type="button" aria-label="إغلاق البحث" onClick={() => setSearchOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-base"><X size={18} /></button></div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {searchResults.length ? searchResults.map((item) => <a key={item.route} href={`#/${item.route}`} onClick={() => { setSearchOpen(false); setSearchText(''); }} className="flex items-center justify-between rounded-xl px-3 py-3 text-sm hover:bg-base"><span>{item.label}</span><span className="text-xs text-muted">فتح الصفحة ←</span></a>) : <p className="p-5 text-center text-sm text-muted">لا توجد نتيجة. جرّب كلمة أخرى.</p>}
            </div>
            <p className="border-t border-line px-3 py-2 text-[11px] text-muted">اختصار البحث: Ctrl + K أو ⌘ + K</p>
          </section>
        </div>
      )}
      {route !== 'assistant' && route !== 'home' && (
        <div className="dalil-launcher fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] right-4 z-30 flex flex-col items-end gap-2 md:bottom-6 md:right-6">
          {dalilToolsOpen && (
            <div id="dalil-launcher-menu" className="dalil-launcher-menu flex min-w-[13.5rem] flex-col gap-1.5 rounded-2xl border border-line bg-card/95 p-2 shadow-2xl backdrop-blur-xl" role="group" aria-label="أدوات دليل">
              <button
                type="button"
                onClick={() => { setdalilToolsOpen(false); setdalilCallOpen(true); }}
                className="dalil-launcher-option"
              >
                <span className="dalil-launcher-option-icon"><Phone size={17} /></span>
                <span><strong>مكالمة المعلم</strong><small>محادثة صوتية مباشرة</small></span>
              </button>
              <a
                href="#/assistant"
                onClick={() => setdalilToolsOpen(false)}
                className="dalil-launcher-option"
              >
                <span className="dalil-launcher-option-icon"><Bot size={17} /></span>
                <span><strong>المساعد الدراسي</strong><small>محادثة وشرح وملفات</small></span>
              </a>
            </div>
          )}
          <button
            type="button"
            aria-label={dalilToolsOpen ? "إغلاق أدوات دليل" : "فتح أدوات دليل"}
            aria-expanded={dalilToolsOpen}
            aria-controls="dalil-launcher-menu"
            onClick={() => setdalilToolsOpen((open) => !open)}
            className="dalil-launcher-trigger"
          >
            <span className="dalil-launcher-trigger-icon">{dalilToolsOpen ? <X size={19} /> : <Bot size={20} />}</span>
            <span>دليل</span>
            <ChevronDown size={15} className={dalilToolsOpen ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
        </div>
      )}      <Suspense fallback={null}><VoiceTeacher open={dalilCallOpen} onClose={() => setdalilCallOpen(false)} /></Suspense>
      {/* الشريط الجانبي (شاشات كبيرة) */}
      <aside className="app-sidebar sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-1 overflow-y-auto p-4 md:flex">
        <Brand />
        <nav className="mt-4 flex flex-col gap-1" aria-label="التنقل الرئيسي">
          {visibleNav.map(({ route: r, label, Icon }) => (
            <a
              key={r}
              href={`#/${r}`}
              aria-current={(route === r || (r === 'more' && !visibleNav.some((n) => n.route === route))) ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                route === r || (r === 'more' && !visibleNav.some((n) => n.route === route))
                  ? 'bg-gradient-to-l from-accent/20 to-accent2/20 text-accent'
                  : 'text-muted hover:bg-card/70 hover:text-main'
              }`}
            >
              <Icon size={18} />
              {label}
            </a>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 pt-3">
          {!online && <OfflineChip />}
          <HeaderButtons theme={theme} onToggle={() => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })} onSearch={() => setSearchOpen(true)} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* ترويسة الجوال */}
        <header className="app-mobile-header sticky top-0 z-10 flex items-center justify-between border-b border-line/70 bg-base/80 px-4 py-3 backdrop-blur-md md:hidden">
          <Brand />
          <div className="flex items-center gap-1">
            {!online && <OfflineChip />}
            <HeaderButtons theme={theme} onToggle={() => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })} onSearch={() => setSearchOpen(true)} />
          </div>
        </header>

        <main className="app-main flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-10" key={route}>
          {hintVisible && PAGE_HINTS[route] && (
            <div className="mx-auto mb-4 flex max-w-4xl items-start gap-3 rounded-2xl border border-accent/25 bg-accent/5 p-3 text-sm" role="status">
              <HelpCircle size={18} className="mt-0.5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1"><p className="font-bold">تلميحة سريعة</p><p className="mt-1 leading-6 text-muted">{PAGE_HINTS[route]}</p></div>
              <button type="button" className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => { setHintVisible(false); try { localStorage.setItem('studyflow-hint-' + route, '1'); } catch { /* لا يؤثر على الاستخدام */ } }}>فهمت</button>
            </div>
          )}
          <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-muted" role="status">جارٍ تحميل الصفحة…</div>}>{route === 'assistant' ? <Assistant onCallOpen={() => setdalilCallOpen(true)} /> : <Page />}</Suspense>
        </main>

        {/* شريط التنقل السفلي (جوال) */}
        <nav
          className="app-mobile-nav fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line/70 bg-base/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
          aria-label="التنقل الرئيسي"
        >
          {visibleMobileNav.map(({ route: r, label, Icon }) => {
            const active = route === r || (r === 'more' && !visibleMobileNav.some((n) => n.route === route));
            return (
            <a
              key={r}
              href={`#/${r}`}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[10px] transition ${
                active ? 'text-accent' : 'text-muted'
              }`}
            >
              <Icon size={20} />
              {label}
            </a>
            );
          })}
        </nav>
      </div>
    </div>
  );
}


function FirstRunSetup() {
  const setBranch = useApp((s) => s.setBranch);
  const updateSettings = useApp((s) => s.updateSettings);
  const currentBranch = useApp((s) => s.settings.branch);
  const currentGrade = useApp((s) => s.settings.grade);
  const [branch, setBranchChoice] = useState<Branch | null>(currentBranch);
  const [grade, setGradeChoice] = useState<Grade | null>(currentGrade);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const continueWithoutBaccalaureate = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ profileConfirmed: true });
    } catch {
      setError('تعذّر حفظ إعداداتك. حاول مرة أخرى.');
      setSaving(false);
    }
  };

  const save = async () => {
    if (!branch || !grade || saving) return;
    setSaving(true);
    setError(null);
    try {
      await setBranch(branch, grade);
    } catch {
      setError('تعذّر حفظ إعداداتك. حاول مرة أخرى.');
      setSaving(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-base px-4 py-8" dir="rtl">
      <section className="card w-full max-w-lg space-y-6 p-6 sm:p-8" aria-labelledby="first-run-title">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" width="54" height="54" className="h-14 w-14 rounded-2xl" />
          <div><p className="text-xs font-bold tracking-widest text-accent" dir="ltr">MASAR · ATHEER</p><h1 id="first-run-title" className="mt-1 text-2xl font-black">لنضبط مسارك الدراسي</h1></div>
        </div>
        <p className="text-sm leading-7 text-muted">اختر مرحلتك وفرعك حتى يعرض التطبيق المواد والأدوات المناسبة. لن نفترض الفرع أو الصف نيابةً عنك.</p>
        <div className="space-y-3">
          <h2 className="font-bold">ما فرعك في البكالوريا؟</h2>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={branch === 'literary'} onClick={() => setBranchChoice('literary')} className={`btn ${branch === 'literary' ? 'btn-primary' : 'btn-ghost'}`}>الفرع الأدبي</button>
            <button type="button" aria-pressed={branch === 'scientific'} onClick={() => setBranchChoice('scientific')} className={`btn ${branch === 'scientific' ? 'btn-primary' : 'btn-ghost'}`}>الفرع العلمي</button>
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="font-bold">ما صفّك الدراسي؟</h2>
          <div className="grid grid-cols-3 gap-2">
            {([10, 11, 12] as Grade[]).map((value) => <button key={value} type="button" aria-pressed={grade === value} onClick={() => setGradeChoice(value)} className={`btn ${grade === value ? 'btn-primary' : 'btn-ghost'}`}>{value === 10 ? 'الأول الثانوي' : value === 11 ? 'الثاني الثانوي' : 'الثالث الثانوي'}</button>)}
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <button type="button" className="btn btn-primary w-full" disabled={!branch || !grade || saving} onClick={() => void save()}>{saving ? 'جارٍ حفظ إعداداتك…' : 'ابدأ استخدام مسار'}</button>
        <div className="space-y-2 border-t border-line pt-4">
          <p className="text-center text-xs text-muted">لست طالب بكالوريا؟ يمكنك استخدام أدوات مسار العامة أو مساحة الجامعة دون تحديد فرع أو صف.</p>
          <button type="button" className="btn btn-ghost w-full" disabled={saving} onClick={() => void continueWithoutBaccalaureate()}>
            متابعة دون اختيار فرع بكالوريا
          </button>
        </div>
        <p className="text-center text-xs text-muted">يمكنك تحديد الفرع والصف لاحقاً من قسم البكالوريا.</p>
      </section>
    </div>
  );
}

function OfflineChip() {
  return (
    <span className="chip text-bad" role="status">
      <WifiOff size={13} /> دون إنترنت
    </span>
  );
}

function Brand() {
  return (
    <a href="#/home" className="masar-brand flex items-center gap-3" aria-label="MASAR | مسار — منصة تعليمية ذكية متكاملة — ضمن منظومة ATHEER | أثير">
      <span className="masar-brand-mark">
        <img src="/icon.svg" alt="" width={38} height={38} className="h-9 w-9 object-contain" />
      </span>
      <span className="masar-brand-copy flex min-w-0 flex-col justify-center">
        <span className="masar-brand-name flex items-center gap-1.5" dir="auto">
          <span dir="ltr">MASAR</span><span className="masar-brand-separator">|</span><span dir="rtl">مسار</span>
        </span>
        <span className="masar-brand-description">منصة تعليمية ذكية متكاملة</span>
        <span className="masar-brand-tagline">تعلّم <span>•</span> نظّم <span>•</span> تطوّر</span>
        <span className="masar-brand-parent"><GraduationCap size={11} strokeWidth={2.2} aria-hidden="true" /><span>ضمن منظومة</span><b dir="ltr">ATHEER</b><span>| أثير</span></span>
      </span>
    </a>
  );
}

function HeaderButtons({ theme, onToggle, onSearch }: { theme: 'dark' | 'light'; onToggle: () => void; onSearch: () => void }) {
  return (
    <>
      <button type="button" onClick={onSearch} aria-label="البحث عن ميزة" title="البحث عن ميزة (Ctrl + K)" className="rounded-xl border border-line bg-card/60 p-2.5 text-muted transition hover:border-accent hover:text-main"><Search size={18} /></button>
      <button
        type="button"
        onClick={onToggle}
        aria-label={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
        className="rounded-xl border border-line bg-card/60 p-2.5 text-muted transition hover:border-accent hover:text-main"
      >
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <a
        href="#/settings"
        aria-label="الإعدادات"
        className="rounded-xl border border-line bg-card/60 p-2.5 text-muted transition hover:border-accent hover:text-main"
      >
        <SettingsIcon size={18} />
      </a>
    </>
  );
}