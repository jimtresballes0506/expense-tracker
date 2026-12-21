import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Calendar } from '../components/Calendar';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/ui';
import { dayLabel, formatMoney, toDateKey } from '../data';
import { goalSaved } from '../goals';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function GoalDepositScreen() {
  const c = useColors();
  const { goalId, mode } = useLocalSearchParams<{ goalId: string; mode?: string }>();
  const { goals, currencySymbol: sym, addGoalDeposit } = useStore();
  const goal = goals.find((g) => g.id === goalId);
  const withdraw = mode === 'withdraw';

  const today = toDateKey(new Date());
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(today);
  const [picking, setPicking] = useState(false);

  if (!goal) return null;
  const saved = goalSaved(goal);
  const amount = Math.round(Number(text.replace(/,/g, '')) * 100) / 100;
  const tooMuch = withdraw && amount > saved;
  const valid = text.trim() !== '' && Number.isFinite(amount) && amount > 0 && !tooMuch;
  const reaches = !withdraw && valid && saved < goal.target && saved + amount >= goal.target;

  const save = () => {
    if (!valid) return;
    addGoalDeposit(goal.id, { amount: withdraw ? -amount : amount, date, note: note.trim() });
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text numberOfLines={1} style={[type.titleLg, { color: c.onSurface, flex: 1 }]}>
          {withdraw ? `Take out of ${goal.name}` : `Add to ${goal.name}`}
        </Text>
        <IconButton name="close" label="Close" onPress={() => router.back()} />
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={[styles.input, styles.moneyInput, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.headlineLg, { color: c.onSurfaceVariant }]}>{sym}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={c.outline}
            autoFocus
            style={[type.headlineLg, { flex: 1, color: c.onSurface }]}
            accessibilityLabel="Amount"
          />
        </View>
        {tooMuch ? (
          <Text style={[type.bodyMd, { color: c.error }]}>Only {formatMoney(saved, sym)} is saved in this goal.</Text>
        ) : (
          <Text style={[type.bodyMd, { color: reaches ? c.primary : c.onSurfaceVariant }]}>
            {reaches
              ? 'This reaches your goal 🎉'
              : `${formatMoney(saved, sym)} saved of ${formatMoney(goal.target, sym, true)}`}
          </Text>
        )}

        <View style={[styles.fields, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            placeholderTextColor={c.outline}
            maxLength={60}
            style={[type.bodyLg, styles.noteInput, { color: c.onSurface }]}
          />
          <Pressable
            onPress={() => setPicking((p) => !p)}
            style={[styles.dateRow, { borderTopColor: c.outlineVariant }]}
            accessibilityRole="button"
            accessibilityLabel={`Date: ${dayLabel(date)}`}
          >
            <Icon name="calendar_today" size={20} color={c.onSurfaceVariant} />
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>{dayLabel(date)}</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          {picking && (
            <Calendar
              value={date}
              maxDate={today}
              onChange={(d) => {
                setDate(d);
                setPicking(false);
              }}
            />
          )}
        </View>

        <Pressable disabled={!valid} onPress={save} style={[styles.save, { backgroundColor: valid ? c.primary : c.surfaceContainer }]}>
          <Text style={[type.titleMd, { color: valid ? c.onPrimary : c.outline }]}>{withdraw ? 'Take out' : 'Add money'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.page, paddingRight: space.md, paddingVertical: space.md },
  body: { paddingHorizontal: space.page, gap: space.md, paddingBottom: space.xxxl },
  input: { height: 64, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  moneyInput: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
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
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.md },
});
