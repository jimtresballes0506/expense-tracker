import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '../components/Icon';
import { Card, IconButton, SectionLabel } from '../components/ui';
import { parseBackup } from '../backup';
import { parseCsv, toCsv } from '../csv';
import { CURRENCIES, toDateKey, type CurrencyCode, type ThemePref } from '../data';
import { LOCK_AFTER_OPTIONS, useLock } from '../lock';
import { DAILY_TIMES } from '../reminderPlan';
import { useReminders } from '../reminders';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export default function SettingsScreen() {
  const c = useColors();
  const {
    currency,
    currencySymbol,
    setCurrency,
    theme,
    setTheme,
    expenses,
    accounts,
    categories,
    recurring,
    importExpenses,
    exportBackup,
    restoreBackup,
  } = useStore();
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const lock = useLock();
  const reminders = useReminders();

  const toggleReminder = async (which: 'bills' | 'daily', on: boolean) => {
    if ((await reminders.setEnabled(which, on)) === 'denied') {
      Alert.alert('Notifications are off for Spendly', 'Allow notifications for Spendly in your phone’s settings, then try again.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const toggleLock = async (on: boolean) => {
    const result = await lock.setEnabled(on);
    if (result === 'no-screen-lock') {
      Alert.alert(
        'Set up a screen lock first',
        "App lock uses your phone's fingerprint, face or PIN. Add one in your phone's settings, then try again.",
      );
    }
  };
  const [busy, setBusy] = useState<'export' | 'import' | 'backup' | 'restore' | null>(null);

  const chooseCurrency = (code: CurrencyCode) => {
    setPickingCurrency(false);
    if (code === currency) return;
    if (expenses.length === 0) {
      setCurrency(code);
      return;
    }
    const symbol = CURRENCIES.find((cur) => cur.code === code)?.symbol;
    Alert.alert(
      `Switch to ${code}?`,
      `Your ${plural(expenses.length, 'expense')} will show with ${symbol} instead of ${currencySymbol}. Amounts are not converted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Switch', onPress: () => setCurrency(code) },
      ],
    );
  };

  const exportCsv = async () => {
    if (expenses.length === 0) {
      Alert.alert('Nothing to export', 'Add an expense first.');
      return;
    }
    setBusy('export');
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'This device cannot share files.');
        return;
      }
      const file = new File(Paths.cache, `spendly-expenses-${toDateKey(new Date())}.csv`);
      file.create({ overwrite: true });
      file.write(toCsv(expenses, accounts, categories, currency));
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: 'Export expenses',
      });
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const backup = async () => {
    setBusy('backup');
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'This device cannot share files.');
        return;
      }
      const file = new File(Paths.cache, `spendly-backup-${toDateKey(new Date())}.json`);
      file.create({ overwrite: true });
      file.write(exportBackup());
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save Spendly backup' });
    } catch (e) {
      Alert.alert('Backup failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', 'application/octet-stream'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const { data, summary } = parseBackup(await new File(result.assets[0].uri).text());
      const when = summary.exportedAt ? ` from ${summary.exportedAt.slice(0, 10)}` : '';
      Alert.alert(
        'Replace all data?',
        `This replaces everything in Spendly with the backup${when}: ${plural(summary.entries, 'entry', 'entries')}, ${plural(
          summary.accounts,
          'account',
        )}, ${plural(summary.recurring, 'recurring entry', 'recurring entries')}${
          summary.goals > 0 ? `, ${plural(summary.goals, 'savings goal')}` : ''
        }. What you have now will be lost.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: () => {
              restoreBackup(data);
              Alert.alert('Restored', 'Your backup has been restored.');
            },
          },
        ],
      );
    } catch (e) {
      Alert.alert('Restore failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const importCsv = async () => {
    setBusy('import');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const { expenses: rows, invalid } = parseCsv(await new File(result.assets[0].uri).text());
      if (rows.length === 0) {
        Alert.alert('No expenses found', 'Choose a CSV file exported from Spendly.');
        return;
      }
      const { added, duplicates, newAccounts, newCategories } = importExpenses(rows);
      const notes = [
        duplicates > 0 && `${plural(duplicates, 'duplicate')} skipped`,
        invalid > 0 && `${plural(invalid, 'unreadable row')} skipped`,
        newAccounts.length > 0 &&
          `new ${newAccounts.length === 1 ? 'account' : 'accounts'} added: ${newAccounts.join(', ')} (set ${newAccounts.length === 1 ? 'its' : 'their'} starting balance in Accounts)`,
        newCategories.length > 0 && `new ${newCategories.length === 1 ? 'category' : 'categories'} added: ${newCategories.join(', ')}`,
      ].filter(Boolean);
      Alert.alert(
        added > 0 ? `Imported ${added} ${added === 1 ? 'entry' : 'entries'}` : 'Nothing new to import',
        notes.length ? `${notes.join(', ')}.` : undefined,
      );
    } catch (e) {
      Alert.alert('Import failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant };

  const actionRow = (label: string, icon: IconName, onPress: () => void, kind: 'export' | 'import' | 'backup' | 'restore', withDivider = false) => (
    <Pressable
      style={({ pressed }) => [styles.row, withDivider && divider, pressed && { backgroundColor: c.surfaceContainer }]}
      onPress={onPress}
      disabled={busy != null}
    >
      <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>{label}</Text>
      {busy === kind ? <ActivityIndicator color={c.primary} /> : <Icon name={icon} size={20} color={c.onSurfaceVariant} />}
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text style={[type.titleLg, { color: c.onSurface }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel>Preferences</SectionLabel>
        <Card>
          <Pressable style={styles.row} onPress={() => setPickingCurrency((v) => !v)}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Currency</Text>
            <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>
              {currency} {currencySymbol}
            </Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          {pickingCurrency && (
            <>
              <Text style={[type.bodyMd, styles.hint, { color: c.onSurfaceVariant }]}>
                Changes the symbol shown. Amounts are not converted.
              </Text>
              {CURRENCIES.map((cur) => (
                <Pressable key={cur.code} style={[styles.row, styles.subRow, divider]} onPress={() => chooseCurrency(cur.code)}>
                  <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>
                    {cur.code} {cur.symbol}
                  </Text>
                  {cur.code === currency && <Icon name="check" size={20} color={c.primary} />}
                </Pressable>
              ))}
            </>
          )}
          <View style={[styles.row, divider]}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Theme</Text>
            <View style={[styles.segment, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
              {THEMES.map((t) => {
                const selected = t.value === theme;
                return (
                  <Pressable
                    key={t.value}
                    onPress={() => setTheme(t.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={[styles.segmentItem, selected && { backgroundColor: c.surface }]}
                  >
                    <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>

        <SectionLabel>Categories &amp; recurring</SectionLabel>
        <Card>
          <Pressable style={styles.row} onPress={() => router.push('/categories')}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Categories</Text>
            <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>{categories.length}</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          <Pressable style={[styles.row, divider]} onPress={() => router.navigate('/budgets')}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Edit category budgets</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          <Pressable style={[styles.row, divider]} onPress={() => router.push('/recurring')}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Recurring entries</Text>
            {recurring.length > 0 && <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>{recurring.length}</Text>}
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
        </Card>

        <SectionLabel>Reminders</SectionLabel>
        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyLg, { color: c.onSurface }]}>Bills due tomorrow</Text>
              <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>The day before a recurring expense, at 9 AM</Text>
            </View>
            <Switch
              value={reminders.bills}
              onValueChange={(on) => toggleReminder('bills', on)}
              trackColor={{ true: c.primary, false: c.surfaceContainer }}
              accessibilityLabel="Bills due tomorrow"
            />
          </View>
          <View style={[styles.row, divider]}>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyLg, { color: c.onSurface }]}>Daily reminder</Text>
              <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
                {"To log your spending. Skipped on days you've added something."}
              </Text>
            </View>
            <Switch
              value={reminders.daily}
              onValueChange={(on) => toggleReminder('daily', on)}
              trackColor={{ true: c.primary, false: c.surfaceContainer }}
              accessibilityLabel="Daily reminder"
            />
          </View>
          {reminders.daily && (
            <View style={[styles.row, divider, { flexWrap: 'wrap' }]}>
              <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Time</Text>
              <View style={[styles.segment, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
                {DAILY_TIMES.map((t) => {
                  const selected = t.hour === reminders.dailyHour && reminders.dailyMinute === 0;
                  return (
                    <Pressable
                      key={t.hour}
                      onPress={() => reminders.setDailyTime(t.hour, 0)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={[styles.segmentItem, selected && { backgroundColor: c.surface }]}
                    >
                      <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        <SectionLabel>Security</SectionLabel>
        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyLg, { color: c.onSurface }]}>App lock</Text>
              <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>{"Fingerprint, face or your phone's PIN"}</Text>
            </View>
            <Switch
              value={lock.enabled}
              onValueChange={toggleLock}
              trackColor={{ true: c.primary, false: c.surfaceContainer }}
              accessibilityLabel="App lock"
            />
          </View>
          {lock.enabled && (
            <View style={[styles.row, divider]}>
              <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Lock after</Text>
              <View style={[styles.segment, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
                {LOCK_AFTER_OPTIONS.map((o) => {
                  const selected = o.seconds === lock.lockAfterSeconds;
                  return (
                    <Pressable
                      key={o.seconds}
                      onPress={() => lock.setLockAfterSeconds(o.seconds)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={[styles.segmentItem, selected && { backgroundColor: c.surface }]}
                    >
                      <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Card>

        <SectionLabel>Backup</SectionLabel>
        <Card>
          {actionRow('Back up everything', 'ios_share', backup, 'backup')}
          {actionRow('Restore from backup', 'file_open', restore, 'restore', true)}
        </Card>
        <Text style={[type.bodyMd, styles.footnote, { color: c.onSurfaceVariant }]}>
          Your data is stored only on this device. A backup file keeps everything (entries, accounts and balances,
          recurring entries, budgets and settings). Save it to Drive or Files regularly.
        </Text>

        <SectionLabel>Spreadsheet</SectionLabel>
        <Card>
          {actionRow('Export to CSV', 'ios_share', exportCsv, 'export')}
          {actionRow('Import from CSV', 'file_open', importCsv, 'import', true)}
        </Card>
        <Text style={[type.bodyMd, styles.footnote, { color: c.onSurfaceVariant }]}>
          CSV has your entries only, for Sheets or Excel. Importing adds to what you have and skips duplicates.
        </Text>

        <Text style={[type.labelMd, { color: c.outline, textAlign: 'center', marginTop: space.xxl }]}>Spendly v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingHorizontal: space.lg },
  subRow: { paddingLeft: space.xxl },
  hint: { paddingHorizontal: space.lg, paddingBottom: space.md },
  footnote: { paddingHorizontal: space.xs },
  segment: { flexDirection: 'row', borderRadius: radius.sm, padding: 2 },
  segmentItem: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.sm - 2 },
});
