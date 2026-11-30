import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, HardDrive, Plus, Trash2, Upload, Volume2 } from 'lucide-react';
import { useApp } from '../store';
import { NumberField, PageTitle } from '../components/ui';
import { SUBJECT_COLORS } from '../seed';
import { exportBackup } from '../lib/backup';
import { toDateKey } from '../lib/utils';
import { speak, type VoiceGender, type VoiceStyle } from '../lib/voice';

export default function SettingsPage() {
  const settings = useApp((s) => s.settings);
  const subjects = useApp((s) => s.subjects);
  const update = useApp((s) => s.updateSettings);
  const addSubject = useApp((s) => s.addSubject);
  const removeSubject = useApp((s) => s.removeSubject);
  const resetAll = useApp((s) => s.resetAll);
  const importBackupText = useApp((s) => s.importBackupText);

  const [name, setName] = useState('');
  const [color, setColor] = useState(SUBJECT_COLORS[0]);
  const [includeBookFiles, setIncludeBookFiles] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void addSubject(name, color);
    setName('');
  };

  const confirmRemove = (id: number, subjectName: string) => {
    if (window.confirm(`حذف «${subjectName}»؟ سيتم حذف أسئلتها ونتائجها أيضاً.`)) void removeSubject(id);
  };

  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        if (est?.usage !== undefined && est.quota !== undefined) setStorage({ usage: est.usage, quota: est.quota });
        setPersisted((await navigator.storage?.persisted?.()) ?? null);
      } catch {
        /* غير مدعوم */
      }
    })();
  }, []);

  const mb = (n: number) => `${(n / (1024 * 1024)).toFixed(1)} م.ب`;

  const askPersist = async () => {
    try {
      setPersisted((await navigator.storage?.persist?.()) ?? false);
    } catch {
      setPersisted(false);
    }
  };

  const doExport = async () => {
    try {
      const blob = new Blob([await exportBackup(includeBookFiles)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `masar-backup-${toDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      void update({ lastBackup: Date.now() });
      setBackupMsg({ kind: 'ok', text: includeBookFiles ? 'تم تجهيز النسخة الاحتياطية مع ملفات الكتب PDF.' : 'تم تجهيز نسخة بيانات الدراسة. لم تُضمّن ملفات PDF.' });
    } catch {
      setBackupMsg({ kind: 'err', text: 'تعذّر إنشاء النسخة الاحتياطية. حاول مجددًا.' });
    }
  };

  const doImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm('سيتم استبدال بيانات الدراسة. إذا تضمنت النسخة بيانات مكتبة الكتب فستُستعاد، وتُستعاد ملفات PDF المرفقة. عند عدم إرفاق PDF، سيُحتفظ فقط بالملفات المحلية المطابقة للكتب المستعادة. النسخ القديمة قد لا تتضمن بيانات الكتب. متابعة؟')) return;
    try {
      await importBackupText(await file.text());
      setBackupMsg({ kind: 'ok', text: 'تمت استعادة النسخة' });
    } catch (err) {
      setBackupMsg({ kind: 'err', text: err instanceof Error ? err.message : 'تعذّرت الاستعادة' });
    }
  };

  const confirmReset = () => {
    if (window.confirm('سيتم حذف كل بياناتك (المهام والجلسات والامتحانات والأسئلة). هل أنت متأكد؟')) void resetAll();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageTitle title="الإعدادات" subtitle="تحكّم بتجربة الدراسة والصوت والبيانات والخصوصية." />

      <section className="card space-y-4">
        <h2 className="font-bold">المؤقت والهدف</h2>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="مدة التركيز" unit="دقيقة" value={settings.focusMin} min={1} max={120} onCommit={(n) => void update({ focusMin: n })} />
          <NumberField label="استراحة قصيرة" unit="دقيقة" value={settings.shortMin} min={1} max={60} onCommit={(n) => void update({ shortMin: n })} />
          <NumberField label="استراحة طويلة" unit="دقيقة" value={settings.longMin} min={1} max={60} onCommit={(n) => void update({ longMin: n })} />
          <NumberField label="الهدف اليومي للدراسة" unit="دقيقة" value={settings.dailyGoalMin} min={10} max={720} onCommit={(n) => void update({ dailyGoalMin: n })} />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>تنبيه صوتي عند انتهاء الجلسة</span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[rgb(var(--accent))]"
            checked={settings.sound}
            onChange={(e) => void update({ sound: e.target.checked })}
          />
        </label>
        <div className="space-y-3 rounded-xl border border-line/70 bg-base/40 p-3">
            <p className="text-sm font-semibold">أصوات مسار ودليل</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs text-muted">
                <span>نوع الصوت</span>
                <select className="input" value={settings.voiceGender ?? 'any'} onChange={(e) => void update({ voiceGender: e.target.value as VoiceGender })}>
                  <option value="any">تلقائي حسب الجهاز</option>
                  <option value="female">نسائي هادئ وفخم</option>
                  <option value="male">رجالي هادئ وفخم</option>
                </select>
              </label>
              <label className="space-y-1 text-xs text-muted">
                <span>طابع الصوت</span>
                <select className="input" value={settings.voiceStyle ?? 'soft'} onChange={(e) => void update({ voiceStyle: e.target.value as VoiceStyle })}>
                  <option value="soft">ناعم وهادئ</option>
                  <option value="strong">قوي وواضح</option>
                  <option value="energetic">حيوي وصاخب</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-xs text-muted">
              <span>سرعة القراءة</span>
              <select className="input" value={settings.voiceRate ?? 1} onChange={(e) => void update({ voiceRate: Number(e.target.value) as 1 | 1.25 | 1.5 })}>
                <option value={1}>عادية (1x)</option>
                <option value={1.25}>سريعة (1.25x)</option>
                <option value={1.5}>سريعة جداً (1.5x)</option>
              </select>
            </label>
            <button type="button" className="btn btn-ghost w-full" onClick={() => speak('مرحباً! هذا اختبار للصوت البشري في منصة مسار.', {}, { gender: settings.voiceGender ?? 'any', style: settings.voiceStyle ?? 'soft', rate: settings.voiceRate ?? 1 })}>
              <Volume2 size={16} /> تجربة الصوت المختار
            </button>
            <p className="text-[11px] leading-relaxed text-muted">يختار مسار صوتاً عربياً من الأصوات المثبتة على جهازك عند توفر بيانات تحدد نوعه. إذا لم يوفّر محرّك الجهاز صوتاً مناسباً، فقد يستخدم الصوت العربي الافتراضي؛ لذلك قد تختلف النتيجة بين الأجهزة.</p>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>المظهر</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1">
            {(['dark', 'light'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={settings.theme === t}
                onClick={() => void update({ theme: t })}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
                  settings.theme === t ? 'bg-gradient-to-l from-accent to-accent2 text-onaccent' : 'text-muted'
                }`}
              >
                {t === 'dark' ? 'أسود' : 'أبيض'}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">المواد الدراسية</h2>
        <ul className="space-y-2">
          {subjects.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-base/40 px-3 py-2">
              <span className="flex items-center gap-2 text-sm">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
              <button
                type="button"
                aria-label={`حذف ${s.name}`}
                onClick={() => confirmRemove(s.id, s.name)}
                className="rounded-lg p-2 text-muted transition hover:bg-bad/10 hover:text-bad"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="space-y-3 border-t border-line pt-3">
          <div className="flex gap-2">
            <input
              className="input"
              placeholder="اسم مادة جديدة"
              aria-label="اسم المادة"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
            />
            <button type="submit" className="btn btn-primary shrink-0" disabled={!name.trim()}>
              <Plus size={16} /> إضافة
            </button>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="لون المادة">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={`لون ${c}`}
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full border-2 transition ${color === c ? 'border-main scale-110' : 'border-transparent'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </form>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">الخصوصية ومعالجة البيانات</h2>
        <p className="text-sm leading-7 text-muted">
          تُحفظ بيانات الدراسة الأساسية وملفات الكتب محلياً على جهازك، ولا توجد حالياً مزامنة سحابية أو حسابات مستخدمين. لكن عند إرسال سؤال أو ملف أو صورة إلى دليل، تُرسل المواد التي اخترت مشاركتها إلى خادم الخدمة ومزوّد الذكاء الاصطناعي لمعالجة الطلب وإنتاج الرد؛ لذلك لا يصح اعتبار محادثات دليل محلية بالكامل.
        </p>
        <p className="text-xs leading-6 text-muted">
          لا ترفع كلمات مرور أو معلومات شخصية حساسة أو بيانات مرضى حقيقية. حذف بيانات التطبيق من الجهاز لا يعني حذف أي نسخة قد تكون خضعت لمعالجة لدى مزوّد الخدمة؛ راجع سياسة الخصوصية المعتمدة للخدمة قبل مشاركة محتوى حساس.
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">البيانات دون إنترنت</h2>
        <p className="text-sm text-muted">
          التطبيق وبياناتك وكتبك المحمّلة تعمل دون إنترنت بعد أول تحميل. لا تتوفر مزامنة سحابية حاليًا ولا توجد حسابات مستخدمين؛ لذا استخدم النسخة الاحتياطية لنقل بياناتك بين الأجهزة.
        </p>
        {storage && (
          <p className="flex items-center gap-2 text-sm">
            <HardDrive size={16} className="text-accent" />
            المستخدم {mb(storage.usage)} من {mb(storage.quota)} تقريباً
          </p>
        )}
        {persisted === false && (
          <button type="button" className="btn btn-ghost" onClick={() => void askPersist()}>
            اطلب حماية البيانات من الحذف التلقائي
          </button>
        )}
        {persisted === true && <p className="text-xs text-ok">تم تفعيل حماية التخزين من الحذف التلقائي.</p>}
        <label className="flex items-start gap-3 rounded-xl border border-line/70 bg-base/40 p-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]" checked={includeBookFiles} onChange={(event) => setIncludeBookFiles(event.target.checked)} />
          <span><strong className="block">تضمين ملفات الكتب PDF</strong><span className="mt-1 block text-xs leading-5 text-muted">اختياري. قد يزيد حجم النسخة كثيراً بحسب عدد الكتب وحجمها.</span></span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => void doExport()}>
            <Download size={16} /> تصدير نسخة احتياطية
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={16} /> استعادة نسخة
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
        </div>
        <p className="text-xs leading-5 text-muted">تتضمن النسخ الجديدة بيانات مكتبة الكتب دائماً (العناوين والمواد)، بينما ملفات PDF اختيارية. عند الاستعادة دون ملفات PDF، لن يتوفر ملف الكتاب على جهاز جديد حتى تعيد إضافته. النسخ القديمة تظل مدعومة.</p>
        {backupMsg && (
          <p role="status" className={`text-sm ${backupMsg.kind === 'ok' ? 'text-ok' : 'text-bad'}`}>
            {backupMsg.text}
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">مسح البيانات</h2>
        <p className="text-sm text-muted">
          قد يؤدي حذف بيانات الموقع من المتصفح أو مسح جميع البيانات إلى فقدان تقدمك وكتبك.
        </p>
        <button type="button" className="btn btn-danger" onClick={confirmReset}>
          <Trash2 size={16} /> مسح كل البيانات
        </button>
      </section>
    </div>
  );
}
