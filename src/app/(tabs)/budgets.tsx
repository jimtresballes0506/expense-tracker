import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../../components/Icon';
import { Card, CategoryBadge, ProgressBar } from '../../components/ui';
import { budgetLevel, CATEGORIES, CATEGORY_INFO, formatMoney, spendingOf, sum, toMonthKey } from '../../data';
import { useStore } from '../../store';
import { space, type, useColors } from '../../theme';

export default function BudgetsScreen() {
  const c = useColors();
  const { expenses, monthlyBudget, categoryBudgets, currencySymbol: sym } = useStore();
  const monthKey = toMonthKey(new Date());

  const spentBy = useMemo(() => {
    const inMonth = spendingOf(expenses.filter((e) => e.date.startsWith(monthKey)));
    return {
      total: sum(inMonth),
      ...Object.fromEntries(CATEGORIES.map((cat) => [cat, sum(inMonth.filter((e) => e.category === cat))])),
    } as Record<string, number>;
  }, [expenses, monthKey]);

  const edit = (key: string) => router.push({ pathname: '/budget', params: { key } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <Text style={[type.headlineLg, styles.title, { color: c.onSurface }]}>Budgets</Text>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => edit('total')}>
          <Card style={styles.monthly}>
            <View style={styles.between}>
              <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Monthly budget</Text>
              <Text style={[type.titleMd, { color: c.onSurface }]}>
                {monthlyBudget != null
                  ? `${formatMoney(spentBy.total, sym, true)} / ${formatMoney(monthlyBudget, sym, true)}`
                  : 'Not set'}
              </Text>
            </View>
            {monthlyBudget != null ? (
              <ProgressBar spent={spentBy.total} budget={monthlyBudget} height={10} />
            ) : (
              <Text style={[type.labelLg, { color: c.primary }]}>Set a monthly budget</Text>
            )}
          </Card>
        </Pressable>

        <Text style={[type.titleMd, { color: c.onSurface, marginTop: space.xxl, marginBottom: space.md }]}>Categories</Text>
        <Card>
          {CATEGORIES.map((cat, i) => {
            const spent = spentBy[cat];
            const budget = categoryBudgets[cat];
            const over = budget != null && budgetLevel(spent, budget) === 'over';
            return (
              <Pressable
                key={cat}
                onPress={() => edit(cat)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: c.surfaceContainer },
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
                ]}
              >
                <CategoryBadge category={cat} size={40} />
                <View style={{ flex: 1, gap: space.sm }}>
                  <View style={styles.between}>
                    <View>
                      <Text style={[type.titleMd, { color: c.onSurface }]}>{CATEGORY_INFO[cat].label}</Text>
                      {over && (
                        <Text style={[type.labelMd, { color: c.error }]}>Over by {formatMoney(spent - budget, sym, true)}</Text>
                      )}
                    </View>
                    <Text style={[type.labelLg, { color: over ? c.error : c.onSurfaceVariant }]}>
                      {budget != null
                        ? `${formatMoney(spent, sym, true)} / ${formatMoney(budget, sym, true)}`
                        : `${formatMoney(spent, sym, true)} · No limit`}
                    </Text>
                  </View>
                  {budget != null && <ProgressBar spent={spent} budget={budget} height={6} />}
                </View>
                <Icon name="chevron_right" size={20} color={c.outline} />
              </Pressable>
            );
          })}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: space.page, paddingTop: space.xxl, paddingBottom: space.lg },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  monthly: { padding: space.xl, gap: space.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
});
