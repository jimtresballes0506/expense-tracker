import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Calendar } from '../components/Calendar';
import { Icon } from '../components/Icon';
import { CategoryBadge, IconButton } from '../components/ui';
import { CATEGORY_COLORS, dayLabel, toDateKey } from '../data';
import { GOAL_EMOJIS } from '../goals';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function GoalEditScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { goals, currencySymbol, saveGoal, deleteGoal } = useStore();
  const existing = id ? goals.find((g) => g.id === id) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? GOAL_EMOJIS[0]);
  const [color, setColor] = useState(existing?.color ?? CATEGORY_COLORS[goals.length % CATEGORY_COLORS.length]);
  const [targetText, setTargetText] = useState(existing ? String(existing.target) : '');
  const [deadline, setDeadline] = useState<string | null>(existing?.deadline ?? null);
  const [picking, setPicking] = useState(false);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDeadline = toDateKey(tomorrow);
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);

  const target = Number(targetText.replace(/,/g, ''));
  const trimmed = name.trim();
  const valid = trimmed !== '' && targetText.trim() !== '' && Number.isFinite(target) && target > 0;
  const emojis = GOAL_EMOJIS.includes(emoji) ? GOAL_EMOJIS : [emoji, ...GOAL_EMOJIS];

  const save = () => {
    if (!valid) return;
    saveGoal({ id: existing?.id, name: trimmed, emoji, color, target: Math.round(target * 100) / 100, deadline });
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    const n = existing.deposits.length;
    Alert.alert(
      `Delete ${existing.name}?`,
      `${n > 0 ? `Its ${n} ${n === 1 ? 'deposit is' : 'deposits are'} removed too. ` : ''}Your account balances don't change.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteGoal(existing.id);
            // Back past the goal's own screen too.
            router.dismissTo('/accounts');
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>{existing ? 'Edit goal' : 'New savings goal'}</Text>
        <View style={{ flexDirection: 'row' }}>
          {existing && <IconButton name="delete" label="Delete goal" onPress={remove} />}
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <CategoryBadge info={{ emoji, color }} size={64} />
          <Text numberOfLines={1} style={[type.titleLg, { color: trimmed ? c.onSurface : c.outline, flex: 1 }]}>
            {trimmed || 'Goal name'}
          </Text>
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Emergency fund, New phone, Trip"
          placeholderTextColor={c.outline}
          autoFocus={!existing}
          maxLength={30}
          style={[type.bodyLg, styles.input, { color: c.onSurface, backgroundColor: c.surface, borderColor: c.outlineVariant }]}
        />

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Target</Text>
        <View style={[styles.input, styles.moneyInput, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>{currencySymbol}</Text>
          <TextInput
            value={targetText}
            onChangeText={setTargetText}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={c.outline}
            style={[type.bodyLg, { flex: 1, color: c.onSurface }]}
            accessibilityLabel="Target amount"
          />
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Deadline</Text>
        <View style={[styles.fields, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Pressable
            onPress={() => {
              if (!deadline) setDeadline(toDateKey(nextYear));
              setPicking((p) => !p);
            }}
            style={styles.dateRow}
            accessibilityRole="button"
            accessibilityLabel={`Deadline: ${deadline ? dayLabel(deadline) : 'none'}`}
          >
            <Icon name="calendar_today" size={20} color={c.onSurfaceVariant} />
            <Text style={[type.bodyLg, { color: deadline ? c.onSurface : c.outline, flex: 1 }]}>
              {deadline ? dayLabel(deadline) : 'No deadline'}
            </Text>
            {deadline ? (
              <Pressable
                onPress={() => {
                  setDeadline(null);
                  setPicking(false);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Remove deadline"
              >
                <Icon name="close" size={18} color={c.onSurfaceVariant} />
              </Pressable>
            ) : (
              <Icon name="chevron_right" size={20} color={c.outline} />
            )}
          </Pressable>
          {picking && deadline && (
            <Calendar
              value={deadline}
              minDate={minDeadline}
              onChange={(d) => {
                setDeadline(d);
                setPicking(false);
              }}
            />
          )}
        </View>
        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
          With a deadline, Spendly shows how much to set aside each month.
        </Text>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Icon</Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {emojis.map((e) => {
            const selected = e === emoji;
            return (
              <Pressable
                key={e}
                onPress={() => setEmoji(e)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={e}
                style={[
                  styles.emoji,
                  { backgroundColor: selected ? `${color}${c.categoryTint}` : c.surface, borderColor: selected ? color : c.outlineVariant },
                ]}
              >
                <Text style={styles.emojiText}>{e}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Color</Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {CATEGORY_COLORS.map((col) => {
            const selected = col === color;
            return (
              <Pressable
                key={col}
                onPress={() => setColor(col)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Color ${col}`}
                style={[styles.swatch, { backgroundColor: col, borderColor: selected ? c.onSurface : 'transparent' }]}
              >
                {selected && <Icon name="check" size={18} color="#FFFFFF" />}
              </Pressable>
            );
          })}
        </View>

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
  body: { paddingHorizontal: space.page, gap: space.sm, paddingBottom: space.xxxl },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  input: { height: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  moneyInput: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fields: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 52, paddingHorizontal: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  emoji: { width: 48, height: 48, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 24 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.xl },
});
