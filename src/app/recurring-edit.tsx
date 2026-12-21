import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryBadge, IconButton } from '../components/ui';
import { CATEGORY_INFO, dayLabel } from '../data';
import { describeSchedule, FREQUENCIES, FREQUENCY_LABEL, type Frequency } from '../recurring';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function RecurringEditScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { recurring, currencySymbol, updateRecurring, deleteRecurring } = useStore();
  const rule = recurring.find((r) => r.id === id);

  const [amountText, setAmountText] = useState(rule ? String(rule.template.amount) : '');
  const [note, setNote] = useState(rule?.template.note ?? '');
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly');
  const [paused, setPaused] = useState(rule?.paused ?? false);

  if (!rule) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: c.background }]}>
        <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>This recurring entry was deleted.</Text>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={[type.labelLg, { color: c.primary }]}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const amount = Number(amountText.replace(/,/g, ''));
  const valid = Number.isFinite(amount) && amount > 0;

  const save = () => {
    if (!valid) return;
    updateRecurring(rule.id, { amount: Math.round(amount * 100) / 100, note: note.trim(), frequency, paused });
    router.back();
  };

  const remove = () => {
    Alert.alert('Stop repeating?', 'Entries it already added stay in your history. No new ones will be added.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => {
          deleteRecurring(rule.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>Recurring entry</Text>
        <View style={{ flexDirection: 'row' }}>
          <IconButton name="delete" label="Stop repeating" onPress={remove} />
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.summary}>
          <CategoryBadge category={rule.template.category} />
          <View style={{ flex: 1 }}>
            <Text style={[type.titleMd, { color: c.onSurface }]}>{CATEGORY_INFO[rule.template.category].label}</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
              {paused ? 'Paused' : `${describeSchedule(frequency, rule.nextDate, rule.anchorDay)} · next ${dayLabel(rule.nextDate)}`}
            </Text>
          </View>
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Amount</Text>
        <View style={[styles.input, styles.moneyInput, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>{currencySymbol}</Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            keyboardType="decimal-pad"
            style={[type.bodyLg, { flex: 1, color: c.onSurface }]}
            accessibilityLabel="Amount"
          />
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Note</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note"
          placeholderTextColor={c.outline}
          maxLength={60}
          style={[type.bodyLg, styles.input, { color: c.onSurface, backgroundColor: c.surface, borderColor: c.outlineVariant }]}
        />

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Repeats</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {FREQUENCIES.map((f) => {
            const selected = f === frequency;
            return (
              <Pressable
                key={f}
                onPress={() => setFrequency(f)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.chip, { backgroundColor: selected ? c.primary : c.surfaceContainer }]}
              >
                <Text style={[type.labelLg, { color: selected ? c.onPrimary : c.onSurface }]}>{FREQUENCY_LABEL[f]}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.pauseRow, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <View style={{ flex: 1 }}>
            <Text style={[type.bodyLg, { color: c.onSurface }]}>Pause</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>No entries are added while paused.</Text>
          </View>
          <Switch
            value={paused}
            onValueChange={setPaused}
            trackColor={{ true: c.primary, false: c.surfaceContainer }}
            accessibilityLabel="Pause"
          />
        </View>

        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
          Changes apply to future entries. Entries already added keep their amount; edit them from Home if needed.
        </Text>

        <Pressable disabled={!valid} onPress={save} style={[styles.save, { backgroundColor: valid ? c.primary : c.surfaceContainer }]}>
          <Text style={[type.titleMd, { color: valid ? c.onPrimary : c.outline }]}>Save</Text>
        </Pressable>
      </ScrollView>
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
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  body: { paddingHorizontal: space.page, gap: space.sm, paddingBottom: space.xxxl },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  input: { height: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  moneyInput: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { paddingHorizontal: space.lg, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  pauseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.lg,
    padding: space.lg,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.xl },
});
