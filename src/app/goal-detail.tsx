import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { Card, CategoryBadge, IconButton } from '../components/ui';
import { dayLabel, formatMoney } from '../data';
import { describeGoal, goalProgress, goalSaved } from '../goals';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function GoalDetailScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { goals, currencySymbol: sym, deleteGoalDeposit } = useStore();
  const goal = goals.find((g) => g.id === id);

  if (!goal) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <View style={styles.header}>
          <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        </View>
        <Text style={[type.bodyLg, { color: c.onSurfaceVariant, padding: space.page }]}>This goal no longer exists.</Text>
      </SafeAreaView>
    );
  }

  const saved = goalSaved(goal);
  const pct = Math.round(goalProgress(goal) * 100);
  const deposits = [...goal.deposits].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const move = (mode: 'add' | 'withdraw') => router.push({ pathname: '/goal-deposit', params: { goalId: goal.id, mode } });

  const removeDeposit = (depositId: string, amount: number) =>
    Alert.alert(`Remove this ${amount >= 0 ? 'deposit' : 'withdrawal'}?`, `${formatMoney(Math.abs(amount), sym)} · ${goal.name}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deleteGoalDeposit(goal.id, depositId) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text numberOfLines={1} style={[type.titleLg, { color: c.onSurface, flex: 1 }]}>
          {goal.name}
        </Text>
        <IconButton name="edit" label="Edit goal" onPress={() => router.push({ pathname: '/goal-edit', params: { id: goal.id } })} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.summary}>
          <View style={styles.top}>
            <CategoryBadge info={goal} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Saved</Text>
              <Text style={[type.displayLg, { color: c.onSurface }]}>{formatMoney(saved, sym)}</Text>
              <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
                of {formatMoney(goal.target, sym, true)}
                {goal.deadline ? ` by ${dayLabel(goal.deadline)}` : ''}
              </Text>
            </View>
            <Text style={[type.headlineLg, { color: goal.color }]}>{pct}%</Text>
          </View>
          <View style={[styles.track, { backgroundColor: c.surfaceContainer }]}>
            <View style={[styles.fill, { width: `${pct}%`, backgroundColor: goal.color }]} />
          </View>
          <Text style={[type.bodyMd, { color: c.onSurface }]}>{describeGoal(goal, sym)}</Text>
        </Card>

        <View style={styles.actions}>
          <Pressable onPress={() => move('add')} style={[styles.action, { backgroundColor: c.primary }]} accessibilityRole="button">
            <Icon name="add" size={20} color={c.onPrimary} />
            <Text style={[type.titleMd, { color: c.onPrimary }]}>Add money</Text>
          </Pressable>
          <Pressable
            onPress={() => move('withdraw')}
            disabled={saved <= 0}
            style={[styles.action, { borderWidth: 1, borderColor: c.outlineVariant, opacity: saved <= 0 ? 0.5 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={[type.titleMd, { color: c.onSurface }]}>Take out</Text>
          </Pressable>
        </View>
        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
          This tracks money you set aside. It doesn’t change your account balances.
        </Text>

        <Text style={[type.titleMd, { color: c.onSurface, marginTop: space.xl }]}>History</Text>
        {deposits.length === 0 ? (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>Nothing saved yet. Tap Add money when you set some aside.</Text>
        ) : (
          <Card>
            {deposits.map((d, i) => (
              <Pressable
                key={d.id}
                onPress={() => removeDeposit(d.id, d.amount)}
                accessibilityHint="Removes this entry"
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: c.surfaceContainer },
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
                    {d.note || (d.amount >= 0 ? 'Added' : 'Taken out')}
                  </Text>
                  <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{dayLabel(d.date)}</Text>
                </View>
                <Text style={[type.titleMd, { color: d.amount >= 0 ? c.primary : c.onSurface, fontVariant: ['tabular-nums'] }]}>
                  {d.amount >= 0 ? '+' : '−'}
                  {formatMoney(Math.abs(d.amount), sym)}
                </Text>
              </Pressable>
            ))}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl, gap: space.md },
  summary: { padding: space.xl, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  track: { height: 10, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  actions: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
  action: { flex: 1, height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
});
