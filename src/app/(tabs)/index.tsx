import { router } from 'expo-router';
import { useMemo } from 'react';
import { Image, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../../components/Icon';
import { Card, CategoryBadge, IconButton, ProgressBar } from '../../components/ui';
import {
  accountBalance,
  CATEGORY_INFO,
  dayLabel,
  daysLeftInMonth,
  formatMoney,
  monthTitle,
  incomeOf,
  isAdjustment,
  isIncome,
  isTransfer,
  spendingOf,
  sum,
  toMonthKey,
  type Expense,
} from '../../data';
import { useStore } from '../../store';
import { radius, space, type, useColors } from '../../theme';

export default function HomeScreen() {
  const c = useColors();
  const { expenses, accounts, monthlyBudget, currencySymbol: sym } = useStore();
  const monthKey = toMonthKey(new Date());
  const balance = useMemo(() => accounts.reduce((t, a) => t + accountBalance(a, expenses), 0), [accounts, expenses]);
  const accountNameById = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const subtitle = (e: Expense) => {
    const base = isAdjustment(e)
      ? (accountNameById.get(e.accountId ?? '') ?? '')
      : isTransfer(e)
      ? `${accountNameById.get(e.accountId ?? '') ?? '?'} → ${accountNameById.get(e.toAccountId ?? '') ?? '?'}`
      : accounts.length > 1
        ? `${CATEGORY_INFO[e.category].label} · ${accountNameById.get(e.accountId ?? '') ?? ''}`
        : CATEGORY_INFO[e.category].label;
    return e.recurringId ? `${base} · 🔁` : base;
  };

  const monthExpenses = useMemo(() => expenses.filter((e) => e.date.startsWith(monthKey)), [expenses, monthKey]);
  const spent = sum(spendingOf(monthExpenses));
  const income = sum(incomeOf(monthExpenses));
  const net = income - spent;

  const sections = useMemo(() => {
    const byDay = new Map<string, Expense[]>();
    [...monthExpenses]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
      .forEach((e) => byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]));
    return [...byDay].map(([date, data]) => {
      const daySpent = sum(spendingOf(data));
      const dayIncome = sum(incomeOf(data));
      const totals = [daySpent > 0 && formatMoney(daySpent, sym), dayIncome > 0 && `+${formatMoney(dayIncome, sym)}`]
        .filter(Boolean)
        .join(' · ');
      return { title: totals ? `${dayLabel(date)} · ${totals}` : dayLabel(date), data };
    });
  }, [monthExpenses, sym]);

  const left = monthlyBudget != null ? monthlyBudget - spent : 0;
  const days = daysLeftInMonth();

  const summary = (
    <Card style={styles.summary}>
      <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Spent this month</Text>
      <View style={styles.amountRow}>
        <Text style={[type.displayLg, { color: c.onSurface }]}>{formatMoney(spent, sym)}</Text>
        {monthlyBudget != null && (
          <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}> of {formatMoney(monthlyBudget, sym, true)}</Text>
        )}
      </View>
      {monthlyBudget != null ? (
        <>
          <ProgressBar spent={spent} budget={monthlyBudget} />
          <Text style={[type.bodyMd, { color: left < 0 ? c.error : c.onSurfaceVariant }]}>
            {left >= 0 ? `${formatMoney(left, sym)} left` : `Over by ${formatMoney(-left, sym)}`} · {days}{' '}
            {days === 1 ? 'day' : 'days'} to go
          </Text>
        </>
      ) : (
        <Pressable onPress={() => router.push({ pathname: '/budget', params: { key: 'total' } })} hitSlop={8}>
          <Text style={[type.labelLg, { color: c.primary }]}>Set a monthly budget</Text>
        </Pressable>
      )}
      <View style={[styles.incomeRow, { borderTopColor: c.outlineVariant }]}>
        {income > 0 && (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
            Income <Text style={{ color: c.primary, fontFamily: type.labelLg.fontFamily }}>{formatMoney(income, sym)}</Text>
          </Text>
        )}
        {income > 0 && (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
            Net{' '}
            <Text style={{ color: net >= 0 ? c.primary : c.error, fontFamily: type.labelLg.fontFamily }}>
              {net > 0 ? '+' : ''}
              {formatMoney(net, sym)}
            </Text>
          </Text>
        )}
        <Pressable onPress={() => router.navigate('/accounts')} hitSlop={8}>
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
            Balance{' '}
            <Text style={{ color: balance < 0 ? c.error : c.onSurface, fontFamily: type.labelLg.fontFamily }}>
              {formatMoney(balance, sym)}
            </Text>
          </Text>
        </Pressable>
      </View>
    </Card>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.headlineLg, { color: c.onSurface }]}>{monthTitle(monthKey)}</Text>
        <IconButton name="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={summary}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Image source={require('../../../assets/empty-illustration.png')} style={styles.emptyImage} />
            <Text style={[type.titleLg, { color: c.onSurface }]}>No expenses yet</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>Tap + to add your first one</Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[type.labelLg, styles.sectionHeader, { color: c.onSurfaceVariant }]}>{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => (
          <Pressable
            onPress={() =>
              isAdjustment(item)
                ? router.push({ pathname: '/account-detail', params: { id: item.accountId ?? '' } })
                : router.push({ pathname: '/add', params: { id: item.id } })
            }
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: pressed ? c.surfaceContainer : c.surface },
              index === 0 && styles.rowFirst,
              index === section.data.length - 1 && styles.rowLast,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
            ]}
          >
            <CategoryBadge category={item.category} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
                {item.note || CATEGORY_INFO[item.category].label}
              </Text>
              <Text numberOfLines={1} style={[type.labelMd, { color: c.onSurfaceVariant }]}>
                {subtitle(item)}
              </Text>
            </View>
            <Text
              style={[
                type.titleMd,
                {
                  color: isIncome(item) ? c.primary : isTransfer(item) || isAdjustment(item) ? c.onSurfaceVariant : c.onSurface,
                  fontVariant: ['tabular-nums'],
                },
              ]}
            >
              {isIncome(item) || (isAdjustment(item) && item.amount > 0) ? '+' : ''}
              {formatMoney(item.amount, sym)}
            </Text>
          </Pressable>
        )}
      />

      <Pressable
        onPress={() => router.push('/add')}
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        style={({ pressed }) => [styles.fab, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 }]}
      >
        <Icon name="add" size={28} color={c.onPrimary} />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.page,
    paddingTop: space.lg,
    paddingBottom: space.lg,
  },
  list: { paddingHorizontal: space.page, paddingBottom: 100 },
  summary: { padding: space.xl, gap: space.md, marginBottom: space.xs },
  incomeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  sectionHeader: { marginTop: space.xxl, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  empty: { alignItems: 'center', gap: space.xs, paddingTop: space.xxxl * 1.5 },
  emptyImage: { width: 144, height: 144, borderRadius: radius.lg, marginBottom: space.lg },
  fab: {
    position: 'absolute',
    right: space.page,
    bottom: space.xl,
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});
