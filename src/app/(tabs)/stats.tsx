import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../../components/Icon';
import { Card, Donut, IconButton } from '../../components/ui';
import {
  formatMoney,
  incomeOf,
  monthName,
  monthTitle,
  shiftMonth,
  spendingOf,
  sum,
  toDateKey,
  toMonthKey,
} from '../../data';
import { useStore } from '../../store';
import { radius, space, type, useColors } from '../../theme';

export default function StatsScreen() {
  const c = useColors();
  const { expenses, currencySymbol: sym, categoryInfo } = useStore();
  const currentMonth = toMonthKey(new Date());
  const [monthKey, setMonthKey] = useState(currentMonth);
  const prevKey = shiftMonth(monthKey, -1);

  const { total, income, prevTotal, rows } = useMemo(() => {
    const all = expenses.filter((e) => e.date.startsWith(monthKey));
    const inMonth = spendingOf(all);
    const total = sum(inMonth);
    const byCategory = new Map<string, number>();
    for (const e of inMonth) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount);
    const rows = [...byCategory]
      .map(([cat, amount]) => ({ cat, amount }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    const prevTotal = sum(spendingOf(expenses.filter((e) => e.date.startsWith(prevKey))));
    return { total, income: sum(incomeOf(all)), prevTotal, rows };
  }, [expenses, monthKey, prevKey]);
  const net = income - total;
  /** Opens Search with this category's entries for the month shown. */
  const showEntries = (category: string) => {
    const first = new Date(`${monthKey}-01T00:00:00`);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    router.push({ pathname: '/search', params: { category, from: `${monthKey}-01`, to: toDateKey(last) } });
  };

  const change = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const up = change != null && change > 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="chevron_left" label="Previous month" onPress={() => setMonthKey(prevKey)} />
        <Text style={[type.titleLg, { color: c.onSurface }]}>{monthTitle(monthKey)}</Text>
        {monthKey < currentMonth ? (
          <IconButton name="chevron_right" label="Next month" onPress={() => setMonthKey(shiftMonth(monthKey, 1))} />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.flowCard}>
          {[
            { label: 'Income', value: formatMoney(income, sym), color: c.primary },
            { label: 'Spent', value: formatMoney(total, sym), color: c.onSurface },
            {
              label: 'Net',
              value: `${net > 0 ? '+' : ''}${formatMoney(net, sym)}`,
              color: net > 0 ? c.primary : net < 0 ? c.error : c.onSurface,
            },
          ].map((f, i) => (
            <View
              key={f.label}
              style={[styles.flowItem, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.outlineVariant }]}
            >
              <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{f.label}</Text>
              <Text style={[type.titleMd, { color: f.color }]} numberOfLines={1} adjustsFontSizeToFit>
                {f.value}
              </Text>
            </View>
          ))}
        </Card>

        <Card style={styles.chartCard}>
          <View style={styles.donutWrap}>
            <Donut slices={rows.map((r) => ({ value: r.amount, color: categoryInfo(r.cat).color }))} />
            <View style={styles.donutCenter}>
              <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>Total spent</Text>
              <Text style={[type.headlineLg, { color: c.onSurface }]}>{formatMoney(total, sym)}</Text>
            </View>
          </View>
        </Card>

        <Text style={[type.titleMd, { color: c.onSurface, marginTop: space.xxl, marginBottom: space.md }]}>By category</Text>
        {rows.length === 0 ? (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>No expenses in {monthName(monthKey)}.</Text>
        ) : (
          <Card>
            {rows.map((r, i) => {
              const pct = total > 0 ? Math.round((r.amount / total) * 100) : 0;
              return (
                <Pressable
                  key={r.cat}
                  onPress={() => showEntries(r.cat)}
                  accessibilityRole="button"
                  accessibilityHint="Shows these entries"
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: c.surfaceContainer },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: categoryInfo(r.cat).color }]} />
                  <View style={{ flex: 1, gap: space.sm }}>
                    <View style={styles.rowTop}>
                      <Text style={[type.titleMd, { color: c.onSurface, flex: 1 }]}>{categoryInfo(r.cat).label}</Text>
                      <Text style={[type.titleMd, { color: c.onSurface }]}>{formatMoney(r.amount, sym, true)}</Text>
                      <Text style={[type.labelMd, styles.pct, { color: c.onSurfaceVariant }]}>{pct}%</Text>
                    </View>
                    <View style={[styles.track, { backgroundColor: c.surfaceContainer }]}>
                      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: categoryInfo(r.cat).color }]} />
                    </View>
                  </View>
                  <Icon name="chevron_right" size={20} color={c.outline} />
                </Pressable>
              );
            })}
          </Card>
        )}

        {change != null && change !== 0 && (
          <View style={[styles.compare, { backgroundColor: up ? c.warningContainer : c.primaryContainer }]}>
            <Icon name={up ? 'arrow_upward' : 'arrow_downward'} size={18} color={up ? c.onWarningContainer : c.primary} />
            <Text style={[type.labelLg, { color: up ? c.onWarningContainer : c.onSurface }]}>
              {Math.abs(change)}% {up ? 'more' : 'less'} than {monthName(prevKey)}
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => router.push({ pathname: '/report', params: { month: monthKey } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.reportLink, { borderColor: c.outlineVariant }, pressed && { backgroundColor: c.surfaceContainer }]}
        >
          <Icon name="ios_share" size={20} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[type.titleMd, { color: c.onSurface }]}>{monthName(monthKey)} report</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>Summary, biggest expenses and goals. Share it as a PDF.</Text>
          </View>
          <Icon name="chevron_right" size={20} color={c.outline} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  reportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xxl,
    padding: space.lg,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  flowCard: { flexDirection: 'row', paddingVertical: space.lg, marginBottom: space.lg },
  flowItem: { flex: 1, alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm },
  chartCard: { padding: space.xl, alignItems: 'center' },
  donutWrap: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },
  donutCenter: { position: 'absolute', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pct: { width: 36, textAlign: 'right' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  track: { height: 6, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  compare: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
  },
});
