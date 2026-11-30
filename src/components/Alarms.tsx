import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Bell, BellRing, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { dueAlarms, formatAlarmTime, isValidTime, notify, type Alarm } from '../lib/alarm';
import { primeAudio } from '../lib/sound';
import { speak, stopSpeaking } from '../lib/voice';
import { toDateKey } from '../lib/utils';

type NativeNotificationPermission = { granted: boolean };
const NativeNotificationPermission = registerPlugin<{ checkNotificationsPermission(): Promise<NativeNotificationPermission>; requestNotificationsPermission(): Promise<NativeNotificationPermission>; }>('NotificationPermission');
const NativeStudyAlarms = registerPlugin<{ scheduleDailyAlarms(options: { alarms: Alarm[] }): Promise<{ scheduled: number }>; cancelAllAlarms(): Promise<void>; checkExactAlarmPermission(): Promise<{ granted: boolean }>; requestExactAlarmPermission(): Promise<{ granted: boolean }>; scheduleTimerCompletion(options: { endAt: number; title: string; body: string }): Promise<void>; cancelTimerCompletion(): Promise<void>; showTestNotification(options: { title: string; body: string }): Promise<void>; }>('StudyAlarmScheduler');

const SNOOZE_MS = 5 * 60_000;
const MAX_ALARMS = 8;

/** بطاقة إدارة المنبّهات في صفحة المؤقّت */
export default function Alarms() {
  const alarms = useApp((s) => s.settings.alarms) ?? [];
  const updateSettings = useApp((s) => s.updateSettings);
  const [time, setTime] = useState('07:00');
  const [label, setLabel] = useState('');
  const [exactAlarmPermission, setExactAlarmPermission] = useState<boolean | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | 'none'>(() =>
    typeof Notification === 'undefined' ? 'none' : Notification.permission,
  );
  const soundEnabled = useApp((s) => s.settings.sound);
  const voiceGender = useApp((s) => s.settings.voiceGender) ?? 'any';
  const voiceStyle = useApp((s) => s.settings.voiceStyle) ?? 'soft';
  const voiceRate = useApp((s) => s.settings.voiceRate) ?? 1;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void NativeNotificationPermission.checkNotificationsPermission().then(({ granted }) => setPerm(granted ? 'granted' : 'default')).catch(() => setPerm('none'));
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    const refresh = () => {
      void NativeStudyAlarms.checkExactAlarmPermission()
        .then(({ granted }) => {
          if (!active) return;
          setExactAlarmPermission(granted);
          if (granted) {
            const enabled = alarms.filter((alarm) => alarm.enabled && isValidTime(alarm.time));
            void NativeStudyAlarms.scheduleDailyAlarms({ alarms: enabled }).catch(() => {});
          }
        })
        .catch(() => { if (active) setExactAlarmPermission(null); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [alarms]);

  const save = (next: Alarm[]) => void updateSettings({ alarms: next });

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidTime(time) || alarms.length >= MAX_ALARMS) return;
    primeAudio();
    save([...alarms, { id: `${Date.now()}`, time, label: label.trim().slice(0, 40) || 'وقت الدراسة', enabled: true }]);
    setLabel('');
  };

  const askPermission = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const { granted } = await NativeNotificationPermission.requestNotificationsPermission();
        setPerm(granted ? 'granted' : 'denied');
        return;
      }
      if (typeof Notification !== 'undefined') setPerm(await Notification.requestPermission());
    } catch { setPerm('none'); }
  };

  return (
    <div className="card space-y-3">
      <h2 className="flex items-center gap-2 font-bold">
        <Bell size={18} className="text-accent" /> منبّه الدراسة
      </h2>
      <p className="text-xs text-muted">
        على Android تُجدول المنبّهات كنظام يومي وتستمر بعد إغلاق التطبيق وإعادة تشغيل الهاتف، مع إشعار وصوت النظام. على المتصفح يجب أن يبقى التطبيق مفتوحًا حتى يعمل الفحص. قد تتأخر الدقة عدة دقائق إذا لم تسمح إعدادات Android بالتنبيهات الدقيقة.
      </p>

      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label" htmlFor="alarm-time">
            الوقت
          </label>
          <input id="alarm-time" type="time" className="input !w-auto" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="min-w-[8rem] flex-1">
          <label className="label" htmlFor="alarm-label">
            اسم المنبّه
          </label>
          <input
            id="alarm-label"
            className="input"
            placeholder="مثال: مراجعة الفيزياء"
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={!isValidTime(time) || alarms.length >= MAX_ALARMS}>
          <Plus size={16} /> إضافة المنبّه
        </button>
      </form>
      <button
        type="button"
        className="btn btn-ghost w-full"
        onClick={() => {
          primeAudio();
          if (soundEnabled) speak('هذا اختبار لمنبّه مسار. الصوت يعمل بشكل صحيح.', {}, { gender: voiceGender, style: voiceStyle, rate: voiceRate });
          if (Capacitor.isNativePlatform()) {
            void NativeStudyAlarms.showTestNotification({ title: 'اختبار منبّه مسار', body: 'تم إرسال إشعار تجريبي من التطبيق.' }).catch(() => {});
          } else {
            void notify('اختبار منبّه مسار', 'تم إرسال إشعار تجريبي من التطبيق.');
          }
        }}
      >
        <BellRing size={16} /> اختبار المنبّه والصوت
      </button>

      {alarms.length > 0 && (
        <ul className="space-y-2">
          {alarms.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line/70 px-3 py-2.5">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]"
                aria-label={`تفعيل منبّه ${a.label}`}
                checked={a.enabled}
                onChange={(e) => save(alarms.map((x) => (x.id === a.id ? { ...x, enabled: e.target.checked } : x)))}
              />
              <div className={`min-w-0 flex-1 ${a.enabled ? '' : 'text-muted'}`}>
                <p className="text-lg font-bold leading-tight">{formatAlarmTime(a.time)}</p>
                <p className="truncate text-xs text-muted">{a.label}</p>
              </div>
              <button
                type="button"
                className="rounded-lg p-2 text-muted hover:text-bad"
                aria-label={`حذف منبّه ${a.label}`}
                onClick={() => save(alarms.filter((x) => x.id !== a.id))}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {perm === 'default' && (
        <button type="button" className="btn btn-ghost w-full text-xs" onClick={() => void askPermission()}>
          {Capacitor.isNativePlatform() ? 'تفعيل إشعارات مسار' : 'السماح بإشعارات المتصفح'}
        </button>
      )}
      {perm === 'granted' && <p className="text-xs text-muted">إذن الإشعارات مفعّل على هذا الجهاز.</p>}
      {Capacitor.isNativePlatform() && exactAlarmPermission === false && (
        <div className="space-y-2 rounded-xl border border-line p-3">
          <p className="text-xs text-muted">لزيادة دقة وقت الرنين، اسمح لمسار باستخدام المنبّهات الدقيقة من إعدادات Android. من دون ذلك سيستخدم النظام جدولة قد تتأخر.</p>
          <button
            type="button"
            className="btn btn-ghost w-full text-xs"
            onClick={() => void NativeStudyAlarms.requestExactAlarmPermission()}
          >
            تفعيل دقة المنبّه في Android
          </button>
        </div>
      )}
      {perm === 'denied' && <p className="text-xs text-muted">الإشعارات محظورة. يمكنك تفعيلها من إعدادات التطبيق في الجهاز.</p>}
    </div>
  );
}

/** يراقب المنبّهات ويُظهر شاشة الرنين. يُركَّب مرة واحدة في التطبيق. */
export function AlarmRinger() {
  const alarms = useApp((s) => s.settings.alarms);
  const voiceGender = useApp((s) => s.settings.voiceGender) ?? 'any';
  const voiceStyle = useApp((s) => s.settings.voiceStyle) ?? 'soft';
  const voiceRate = useApp((s) => s.settings.voiceRate) ?? 1;
  const soundEnabled = useApp((s) => s.settings.sound);
  const updateSettings = useApp((s) => s.updateSettings);
  const timerRunning = useApp((s) => s.timer.running);
  const timerEndAt = useApp((s) => s.timer.endAt);
  const timerMode = useApp((s) => s.timer.mode);
  const [ringing, setRinging] = useState<Alarm | null>(null);
  const alarmsRef = useRef(alarms);
  alarmsRef.current = alarms;
  const snoozeTimer = useRef<number | null>(null);
  const ringingRef = useRef<Alarm | null>(null);

  // جدولة نهاية المؤقّت في Android حتى يصل إشعار النظام إذا كان التطبيق مغلقاً.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    if (timerRunning && timerEndAt !== null && timerEndAt > Date.now()) {
      const focus = timerMode === 'focus';
      void NativeStudyAlarms.scheduleTimerCompletion({
        endAt: timerEndAt,
        title: focus ? 'انتهت جلسة التركيز' : 'انتهت الاستراحة',
        body: focus ? 'أحسنت. حان وقت الاستراحة.' : 'انتهت الاستراحة. يمكنك بدء جلسة تركيز جديدة.',
      }).catch(() => {});
    } else {
      void NativeStudyAlarms.cancelTimerCompletion().catch(() => {});
    }
  }, [timerRunning, timerEndAt, timerMode]);

  // جدولة المنبّهات داخل Android حتى تستمر بعد إغلاق الواجهة أو إعادة تشغيل الجهاز.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const active = (alarms ?? []).filter((alarm) => alarm.enabled && isValidTime(alarm.time));
    void NativeStudyAlarms.scheduleDailyAlarms({ alarms: active }).catch(() => {
      // يبقى فحص الواجهة فعالاً عند تعذر الجدولة الأصلية.
    });
  }, [alarms]);

  useEffect(() => {
    ringingRef.current = ringing;
  }, [ringing]);

  // فحص كل 5 ثوانٍ
  useEffect(() => {
    const id = window.setInterval(() => {
      if (ringingRef.current) return;
      const list = alarmsRef.current ?? [];
      const today = toDateKey();
      const due = dueAlarms(list, new Date(), today);
      if (due.length === 0) return;
      const next = due[0];
      // نعالج منبهاً واحداً في كل مرة حتى لا تُسقط المنبهات المتزامنة بعضها.
      ringingRef.current = next;
      void updateSettings({ alarms: list.map((a) => (a.id === next.id ? { ...a, lastFired: today } : a)) });
      setRinging(next);
      void notify('حان وقت الدراسة', next.label);
    }, 5000);
    return () => window.clearInterval(id);
  }, [updateSettings]);

  // يتكرر صوت المنبّه حتى إيقافه، ويتوقف تلقائيًا بعد دقيقة
  useEffect(() => {
    if (!ringing) return;
    const announce = () => { if (soundEnabled) speak(`حان وقت الدراسة. ${ringing.label}.`, {}, { gender: voiceGender, style: voiceStyle, rate: voiceRate }); };
    announce();
    const every = window.setInterval(announce, 6500);
    const stop = window.setTimeout(() => setRinging(null), 60_000);
    return () => {
      window.clearInterval(every);
      window.clearTimeout(stop);
      stopSpeaking();
    };
  }, [ringing, voiceGender, voiceStyle, voiceRate, soundEnabled]);

  useEffect(
    () => () => {
      if (snoozeTimer.current) window.clearTimeout(snoozeTimer.current);
    },
    [],
  );

  if (!ringing) return null;

  const snooze = () => {
    const a = ringing;
    ringingRef.current = null;
    setRinging(null);
    if (snoozeTimer.current) window.clearTimeout(snoozeTimer.current);
    snoozeTimer.current = window.setTimeout(() => setRinging(a), SNOOZE_MS);
  };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-base/90 p-6 backdrop-blur" role="alertdialog" aria-label="المنبّه">
      <div className="card w-full max-w-sm space-y-5 text-center">
        <BellRing size={44} className="mx-auto animate-pulse text-accent" />
        <div>
          <p className="text-3xl font-extrabold">{formatAlarmTime(ringing.time)}</p>
          <p className="mt-1 text-lg">{ringing.label}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn btn-ghost" onClick={snooze}>
            تأجيل 5 دقائق
          </button>
          <button type="button" className="btn btn-primary" onClick={() => { ringingRef.current = null; setRinging(null); }}>
            إيقاف المنبّه
          </button>
        </div>
      </div>
    </div>
  );
}
