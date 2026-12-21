import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, type Href } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { DEFAULT_REMINDERS, planReminders, type ReminderSettings } from './reminderPlan';
import { useStore } from './store';

/** Reminders are scheduled on this phone, so the settings stay here too (not in backups). */
const REMINDERS_KEY = 'spendly-reminders-v1';
const CHANNEL_ID = 'reminders';

// While Spendly is open, still show reminders, quietly.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function loadSettings(): ReminderSettings {
  try {
    const raw = Storage.getItemSync(REMINDERS_KEY);
    const s = raw ? (JSON.parse(raw) as Partial<ReminderSettings>) : {};
    return {
      bills: s.bills === true,
      daily: s.daily === true,
      dailyHour: typeof s.dailyHour === 'number' ? s.dailyHour : DEFAULT_REMINDERS.dailyHour,
      dailyMinute: typeof s.dailyMinute === 'number' ? s.dailyMinute : DEFAULT_REMINDERS.dailyMinute,
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

/** Android needs a channel before it shows the permission prompt (Android 13+) or any notification. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    description: 'Bills due tomorrow and the daily reminder to log spending',
    importance: AndroidImportance.HIGH,
  });
}

/** Asks for permission if it hasn't been refused for good. */
async function requestPermission() {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

type ReminderContextValue = ReminderSettings & {
  /** Turns a reminder on (asking for permission first) or off. 'denied' = notifications are off for Spendly. */
  setEnabled: (which: 'bills' | 'daily', on: boolean) => Promise<'ok' | 'denied'>;
  setDailyTime: (hour: number, minute: number) => void;
};

const ReminderContext = createContext<ReminderContextValue | null>(null);

export function useReminders() {
  const value = useContext(ReminderContext);
  if (!value) throw new Error('useReminders must be used inside ReminderProvider');
  return value;
}

export function ReminderProvider({ children }: { children: ReactNode }) {
  const { expenses, recurring, accounts, categoryInfo, currencySymbol } = useStore();
  const [settings, setSettings] = useState<ReminderSettings>(loadSettings);
  // Bumped when the app comes back to the foreground, so a new day gets a fresh plan.
  const [wake, setWake] = useState(0);
  // Schedules one plan at a time; a newer plan waits for the previous one to finish.
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    Storage.setItem(REMINDERS_KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') setWake((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // Plan again (debounced) whenever anything a reminder depends on changes.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      queue.current = queue.current
        .then(async () => {
          await Notifications.cancelAllScheduledNotificationsAsync();
          if (!settings.bills && !settings.daily) return;
          if (!(await Notifications.getPermissionsAsync()).granted) return;
          await ensureChannel();
          const plan = planReminders({
            settings,
            rules: recurring,
            entries: expenses,
            accounts,
            categoryLabel: (id) => categoryInfo(id).label,
            symbol: currencySymbol,
            now: new Date(),
          });
          for (const r of plan) {
            await Notifications.scheduleNotificationAsync({
              identifier: r.id,
              content: { title: r.title, body: r.body, data: { url: r.url } },
              trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: CHANNEL_ID },
            });
          }
        })
        .catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [settings, recurring, expenses, accounts, categoryInfo, currencySymbol, wake]);

  // Tapping a reminder opens the matching screen, also when it started the app.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as Href);
    };
    open(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      open(response);
      Notifications.clearLastNotificationResponse();
    });
    return () => sub.remove();
  }, []);

  const setEnabled = useCallback<ReminderContextValue['setEnabled']>(async (which, on) => {
    if (on && !(await requestPermission())) return 'denied';
    setSettings((s) => ({ ...s, [which]: on }));
    return 'ok';
  }, []);

  const setDailyTime = useCallback((dailyHour: number, dailyMinute: number) => setSettings((s) => ({ ...s, dailyHour, dailyMinute })), []);

  const value = useMemo(() => ({ ...settings, setEnabled, setDailyTime }), [settings, setEnabled, setDailyTime]);
  return <ReminderContext.Provider value={value}>{children}</ReminderContext.Provider>;
}
