import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Calendar } from '../components/Calendar';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/ui';
import { ACCOUNT_TYPE_INFO, categoriesFor, dayLabel, toDateKey, type AnyCategory, type EntryKind } from '../data';
import { FREQUENCIES, FREQUENCY_LABEL, repeatHint, type Frequency } from '../recurring';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const KIND_LABEL: Record<EntryKind, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  adjustment: 'Adjustment',
};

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
  const { expenses, accounts, recurring, defaultAccountId, saveExpense, deleteExpense, currencySymbol, categories, categoryInfo } = useStore();
  const existing = id ? expenses.find((e) => e.id === id) : undefined;

  const [raw, setRaw] = useState(existing ? String(existing.amount) : '');
  const [kind, setKind] = useState<EntryKind>(existing?.kind ?? 'expense');
  const [category, setCategory] = useState<AnyCategory>(existing?.category ?? categoriesFor('expense', categories)[0]);
  // Ids that existed when "New" was tapped: a category added on that screen is selected on return.
  const idsBeforeNew = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!idsBeforeNew.current) return;
    const created = categories.find((cat) => !idsBeforeNew.current!.has(cat.id));
    if (created) {
      idsBeforeNew.current = null;
      setCategory(created.id);
    }
  }, [categories]);
  const newCategory = () => {
    idsBeforeNew.current = new Set(categories.map((cat) => cat.id));
    router.push({ pathname: '/category-edit', params: { kind: kind === 'income' ? 'income' : 'expense' } });
  };
  const [fromId, setFromId] = useState(existing?.accountId ?? defaultAccountId);
  const [pickedToId, setToId] = useState(existing?.toAccountId);
  // Falls back to another account, e.g. right after the user adds their second one.
  const toId = pickedToId && pickedToId !== fromId ? pickedToId : (accounts.find((a) => a.id !== fromId)?.id ?? fromId);
  const switchKind = (next: EntryKind) => {
    if (next === kind) return;
    setKind(next);
    setCategory(categoriesFor(next, categories)[0]);
  };
  const noun = KIND_LABEL[kind];
  const [note, setNote] = useState(existing?.note ?? '');
  const [date, setDate] = useState(existing?.date ?? toDateKey(new Date()));
  const [picking, setPicking] = useState<'date' | 'from' | 'to' | 'repeat' | null>(null);
  const togglePicker = (p: 'date' | 'from' | 'to' | 'repeat') => setPicking((cur) => (cur === p ? null : p));
  const [repeat, setRepeat] = useState<Frequency | 'never'>('never');
  const rule = existing?.recurringId ? recurring.find((r) => r.id === existing.recurringId) : undefined;

  const isTransfer = kind === 'transfer';
  const canTransfer = accounts.length >= 2;
  const accountName = (accountId: string) => {
    const a = accounts.find((x) => x.id === accountId);
    return a ? `${ACCOUNT_TYPE_INFO[a.type].emoji} ${a.name}` : '';
  };

  const today = toDateKey(new Date());

  const amount = Number(raw);
  const canSave = raw !== '' && amount > 0 && (!isTransfer || (canTransfer && fromId !== toId));

  const save = () => {
    if (!canSave) return;
    saveExpense({
      id: existing?.id,
      kind,
      amount: Math.round(amount * 100) / 100,
      category,
      note: note.trim(),
      date,
      accountId: fromId,
      toAccountId: isTransfer ? toId : undefined,
      repeat: repeat === 'never' ? undefined : repeat,
    });
    router.back();
  };

  const accountRow = (which: 'from' | 'to', label: string, value: string) => (
    <Pressable
      onPress={() => togglePicker(which)}
      style={[styles.fieldRow, { borderTopColor: c.outlineVariant }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={[type.bodyLg, styles.fieldLabel, { color: c.onSurfaceVariant }]}>{label}</Text>
      <Text numberOfLines={1} style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>
        {value}
      </Text>
      <Icon name="chevron_right" size={20} color={c.outline} />
    </Pressable>
  );

  const chipRow = <T extends string>(items: { key: T; label: string }[], selected: T, onPick: (key: T) => void) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
      {items.map((item) => {
        const on = item.key === selected;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              onPick(item.key);
              setPicking(null);
            }}
            style={[styles.chip, { backgroundColor: on ? c.primary : c.surfaceContainer }]}
          >
            <Text style={[type.labelLg, { color: on ? c.onPrimary : c.onSurface }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
  const accountChips = (exclude?: string) =>
    accounts.filter((a) => a.id !== exclude).map((a) => ({ key: a.id, label: accountName(a.id) }));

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
          {(['expense', 'income', 'transfer'] as const).map((k) => {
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
                  {KIND_LABEL[k]}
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

        {isTransfer && !canTransfer && (
          <View style={[styles.notice, { backgroundColor: c.surfaceContainer }]}>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant, flex: 1 }]}>
              Transfers move money between your own accounts. Add a second account first.
            </Text>
            <Pressable onPress={() => router.push('/account')} hitSlop={8}>
              <Text style={[type.labelLg, { color: c.primary }]}>Add account</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.chips, isTransfer && { display: 'none' }]} accessibilityRole="radiogroup">
          {categoriesFor(kind, categories).map((cat) => {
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
                  {categoryInfo(cat).emoji} {categoryInfo(cat).label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={newCategory}
            accessibilityRole="button"
            accessibilityLabel="New category"
            style={[styles.chip, styles.newChip, { borderColor: c.outlineVariant }]}
          >
            <Icon name="add" size={18} color={c.primary} />
            <Text style={[type.labelLg, { color: c.primary }]}>New</Text>
          </Pressable>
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
          {accountRow('from', kind === 'income' ? 'To' : 'From', accountName(fromId))}
          {picking === 'from' &&
            chipRow(accountChips(), fromId, (key) => {
              setFromId(key);
            })}
          {isTransfer && canTransfer && accountRow('to', 'To', accountName(toId))}
          {isTransfer && picking === 'to' && chipRow(accountChips(fromId), toId, setToId)}
          <Pressable
            onPress={() => togglePicker('date')}
            style={[styles.fieldRow, { borderTopColor: c.outlineVariant }]}
            accessibilityRole="button"
            accessibilityLabel={`Date: ${dayLabel(date)}`}
          >
            <Icon name="calendar_today" size={20} color={c.onSurfaceVariant} />
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>{dayLabel(date)}</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          {picking === 'date' && (
            <Calendar
              value={date}
              maxDate={today}
              onChange={(d) => {
                setDate(d);
                setPicking(null);
              }}
            />
          )}
          {rule ? (
            <Pressable
              onPress={() => router.push({ pathname: '/recurring-edit', params: { id: rule.id } })}
              style={[styles.fieldRow, { borderTopColor: c.outlineVariant }]}
              accessibilityRole="button"
            >
              <Icon name="repeat" size={20} color={c.onSurfaceVariant} />
              <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>
                Repeats {FREQUENCY_LABEL[rule.frequency].toLowerCase()}
                {rule.paused ? ' (paused)' : ''}
              </Text>
              <Text style={[type.labelLg, { color: c.primary }]}>Manage</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => togglePicker('repeat')}
              style={[styles.fieldRow, { borderTopColor: c.outlineVariant }]}
              accessibilityRole="button"
              accessibilityLabel={`Repeat: ${repeat === 'never' ? 'Never' : FREQUENCY_LABEL[repeat]}`}
            >
              <Icon name="repeat" size={20} color={c.onSurfaceVariant} />
              <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>
                {repeat === 'never' ? "Doesn't repeat" : `Repeats ${FREQUENCY_LABEL[repeat].toLowerCase()}`}
              </Text>
              <Icon name="chevron_right" size={20} color={c.outline} />
            </Pressable>
          )}
          {!rule &&
            picking === 'repeat' &&
            chipRow<Frequency | 'never'>(
              [{ key: 'never', label: 'Never' }, ...FREQUENCIES.map((f) => ({ key: f, label: FREQUENCY_LABEL[f] }))],
              repeat,
              setRepeat,
            )}
        </View>
        {!rule && repeat !== 'never' && (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant, marginTop: -space.md }]}>
            {repeatHint(repeat, date)}
          </Text>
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
  newChip: { flexDirection: 'row', gap: space.xs, borderWidth: 1, paddingLeft: space.md },
  fields: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  noteInput: { height: 52, paddingHorizontal: space.lg },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    height: 52,
    paddingHorizontal: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fieldLabel: { width: 48 },
  days: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
  },
  bottom: { paddingHorizontal: space.page, paddingBottom: space.sm, gap: space.md },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { width: '33.333%', height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
});
