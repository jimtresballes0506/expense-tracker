import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { IconButton } from '../components/ui';
import { categoriesFor, CATEGORY_INFO, dayLabel, isIncome, toDateKey, type AnyCategory, type EntryKind } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace'] as const;

function pressKey(raw: string, key: (typeof KEYS)[number]) {
  if (key === 'backspace') return raw.slice(0, -1);
  if (key === '.') return raw.includes('.') ? raw : raw ? `${raw}.` : '0.';
  const [, dec] = raw.split('.');
  if (dec != null && dec.length >= 2) return raw;
  if (raw === '0') return key;
  return raw.length < 9 ? raw + key : raw;
}

export default function AddExpenseScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { expenses, saveExpense, deleteExpense, currencySymbol } = useStore();
  const existing = id ? expenses.find((e) => e.id === id) : undefined;

  const [raw, setRaw] = useState(existing ? String(existing.amount) : '');
  const [kind, setKind] = useState<EntryKind>(existing && isIncome(existing) ? 'income' : 'expense');
  const [category, setCategory] = useState<AnyCategory>(existing?.category ?? 'food');
  const switchKind = (next: EntryKind) => {
    if (next === kind) return;
    setKind(next);
    setCategory(next === 'income' ? 'salary' : 'food');
  };
  const noun = kind === 'income' ? 'Income' : 'Expense';
  const [note, setNote] = useState(existing?.note ?? '');
  const [date, setDate] = useState(existing?.date ?? toDateKey(new Date()));
  const [pickingDate, setPickingDate] = useState(false);

  const recentDays = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - i);
        return toDateKey(d);
      }),
    [],
  );

  const amount = Number(raw);
  const canSave = raw !== '' && amount > 0;

  const save = () => {
    if (!canSave) return;
    saveExpense({ id: existing?.id, kind, amount: Math.round(amount * 100) / 100, category, note: note.trim(), date });
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert(`Delete ${noun.toLowerCase()}?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteExpense(existing.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>{`${existing ? 'Edit' : 'Add'} ${noun}`}</Text>
        <View style={{ flexDirection: 'row' }}>
          {existing && <IconButton name="delete" label={`Delete ${noun.toLowerCase()}`} onPress={remove} />}
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.top} keyboardShouldPersistTaps="handled">
        <View style={[styles.kindSwitch, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
          {(['expense', 'income'] as const).map((k) => {
            const selected = k === kind;
            return (
              <Pressable
                key={k}
                onPress={() => switchKind(k)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.kindItem, selected && { backgroundColor: c.surface }]}
              >
                <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>
                  {k === 'income' ? 'Income' : 'Expense'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text
          style={[styles.amount, { color: !raw ? c.outline : kind === 'income' ? c.primary : c.onSurface }]}
          accessibilityLabel={`Amount ${currencySymbol}${raw || '0'}`}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {kind === 'income' && raw ? '+' : ''}
          {currencySymbol}
          {raw || '0.00'}
        </Text>

        <View style={styles.chips} accessibilityRole="radiogroup">
          {categoriesFor(kind).map((cat) => {
            const selected = cat === category;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.chip, { backgroundColor: selected ? c.primary : c.surfaceContainer }]}
              >
                <Text style={[type.labelLg, { color: selected ? c.onPrimary : c.onSurface }]}>
                  {CATEGORY_INFO[cat].emoji} {CATEGORY_INFO[cat].label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.fields, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note"
            placeholderTextColor={c.outline}
            style={[type.bodyLg, styles.noteInput, { color: c.onSurface }]}
            returnKeyType="done"
            maxLength={60}
          />
          <Pressable
            onPress={() => setPickingDate((v) => !v)}
            style={[styles.dateRow, { borderTopColor: c.outlineVariant }]}
            accessibilityRole="button"
            accessibilityLabel={`Date: ${dayLabel(date)}`}
          >
            <Icon name="calendar_today" size={20} color={c.onSurfaceVariant} />
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>{dayLabel(date)}</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
        </View>

        {pickingDate && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
            {recentDays.map((d) => {
              const selected = d === date;
              return (
                <Pressable
                  key={d}
                  onPress={() => {
                    setDate(d);
                    setPickingDate(false);
                  }}
                  style={[styles.chip, { backgroundColor: selected ? c.primary : c.surfaceContainer }]}
                >
                  <Text style={[type.labelLg, { color: selected ? c.onPrimary : c.onSurface }]}>{dayLabel(d)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </ScrollView>

      <View style={styles.bottom}>
        <Pressable
          onPress={save}
          disabled={!canSave}
          style={[styles.save, { backgroundColor: canSave ? c.primary : c.surfaceContainer }]}
        >
          <Text style={[type.titleMd, { color: canSave ? c.onPrimary : c.outline }]}>Save</Text>
        </Pressable>
        <View style={styles.keypad}>
          {KEYS.map((key) => (
            <Pressable
              key={key}
              onPress={() => setRaw((r) => pressKey(r, key))}
              accessibilityLabel={key === 'backspace' ? 'Delete digit' : key}
              style={({ pressed }) => [styles.key, pressed && { backgroundColor: c.surfaceContainer }]}
            >
              {key === 'backspace' ? (
                <Icon name="backspace" size={22} color={c.onSurface} />
              ) : (
                <Text style={[type.headlineLg, { color: c.onSurface }]}>{key}</Text>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.page,
    paddingRight: space.md,
    paddingVertical: space.md,
  },
  top: { paddingHorizontal: space.page, gap: space.xl, paddingBottom: space.lg },
  kindSwitch: { flexDirection: 'row', alignSelf: 'center', borderRadius: radius.full, padding: 3 },
  kindItem: { paddingHorizontal: space.xl, paddingVertical: space.sm, borderRadius: radius.full },
  amount: { fontFamily: 'Inter_700Bold', fontSize: 48, lineHeight: 58, letterSpacing: -1, textAlign: 'center', marginTop: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  chip: { paddingHorizontal: space.lg, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  fields: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  noteInput: { height: 52, paddingHorizontal: space.lg },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    height: 52,
    paddingHorizontal: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  days: { gap: space.sm },
  bottom: { paddingHorizontal: space.page, paddingBottom: space.sm, gap: space.md },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { width: '33.333%', height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
});
