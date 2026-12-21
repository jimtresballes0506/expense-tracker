import * as LocalAuthentication from 'expo-local-authentication';
import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, space, type, useColors } from './theme';

/**
 * Lock settings belong to this phone, not to your data, so they are kept apart from the main store and are
 * not part of backups (restoring on another phone must never lock you out).
 */
const LOCK_KEY = 'spendly-lock-v1';

export const LOCK_AFTER_OPTIONS = [
  { seconds: 0, label: 'Now' },
  { seconds: 60, label: '1 min' },
  { seconds: 300, label: '5 min' },
] as const;

type LockSettings = { enabled: boolean; lockAfterSeconds: number };

function loadSettings(): LockSettings {
  try {
    const raw = Storage.getItemSync(LOCK_KEY);
    const s = raw ? (JSON.parse(raw) as Partial<LockSettings>) : {};
    return { enabled: s.enabled === true, lockAfterSeconds: typeof s.lockAfterSeconds === 'number' ? s.lockAfterSeconds : 0 };
  } catch {
    return { enabled: false, lockAfterSeconds: 0 };
  }
}

/** True when the phone has a fingerprint, face, or PIN/pattern/password set up. */
export async function canLock() {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) > LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export async function authenticate(promptMessage = 'Unlock Spendly') {
  const result = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel' });
  return result.success;
}

type LockContextValue = LockSettings & {
  /** Asks the user to authenticate first; returns false if they couldn't or the phone has no screen lock. */
  setEnabled: (enabled: boolean) => Promise<'ok' | 'no-screen-lock' | 'failed'>;
  setLockAfterSeconds: (seconds: number) => void;
};

const LockContext = createContext<LockContextValue | null>(null);

export function useLock() {
  const value = useContext(LockContext);
  if (!value) throw new Error('useLock must be used inside LockProvider');
  return value;
}

export function LockProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const [settings, setSettings] = useState<LockSettings>(loadSettings);
  const [locked, setLocked] = useState(settings.enabled);
  // Hides the screen in the app switcher while the lock is on.
  const [covered, setCovered] = useState(false);
  const authenticating = useRef(false);
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    Storage.setItem(LOCK_KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings]);

  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      // If the phone's screen lock was removed, don't trap the user out of their data.
      if (!(await canLock()) || (await authenticate())) setLocked(false);
    } finally {
      authenticating.current = false;
    }
  }, []);

  // Ask right away when the app opens locked.
  useEffect(() => {
    if (locked) unlock();
    // Only on first launch; later locks prompt from the AppState handler below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      // The fingerprint/PIN prompt itself can briefly background the app; ignore that.
      if (!settings.enabled || authenticating.current) return;
      if (status === 'active') {
        setCovered(false);
        const away = backgroundedAt.current;
        backgroundedAt.current = null;
        if (away != null && Date.now() - away >= settings.lockAfterSeconds * 1000) {
          setLocked(true);
          unlock();
        }
      } else {
        setCovered(true);
        if (status === 'background' && backgroundedAt.current == null) backgroundedAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [settings, unlock]);

  const setEnabled = useCallback<LockContextValue['setEnabled']>(async (enabled) => {
    if (enabled && !(await canLock())) return 'no-screen-lock';
    authenticating.current = true;
    try {
      const ok = await authenticate(enabled ? 'Confirm to turn on app lock' : 'Confirm to turn off app lock');
      if (!ok) return 'failed';
      setSettings((s) => ({ ...s, enabled }));
      return 'ok';
    } finally {
      authenticating.current = false;
    }
  }, []);

  const setLockAfterSeconds = useCallback((lockAfterSeconds: number) => setSettings((s) => ({ ...s, lockAfterSeconds })), []);

  const value = useMemo(() => ({ ...settings, setEnabled, setLockAfterSeconds }), [settings, setEnabled, setLockAfterSeconds]);

  return (
    <LockContext.Provider value={value}>
      {children}
      {(locked || covered) && (
        <View style={[StyleSheet.absoluteFill, styles.lock, { backgroundColor: c.primary }]}>
          <Image source={require('../assets/splash-icon.png')} style={styles.logo} resizeMode="contain" />
          {locked && (
            <Pressable
              onPress={unlock}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, { backgroundColor: c.onPrimary, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[type.titleMd, { color: c.primary }]}>Unlock</Text>
            </Pressable>
          )}
        </View>
      )}
    </LockContext.Provider>
  );
}

const styles = StyleSheet.create({
  lock: { alignItems: 'center', justifyContent: 'center', gap: space.xxxl, zIndex: 1000, elevation: 1000 },
  logo: { width: 180, height: 180 },
  button: { height: 52, paddingHorizontal: space.xxxl, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
