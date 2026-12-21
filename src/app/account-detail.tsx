import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, CategoryBadge, IconButton } from '../components/ui';
import {
  accountBalance,
  ACCOUNT_TYPE_INFO,
  CATEGORY_INFO,
  dayLabel,
  effectOn,
  formatMoney,
  isAdjustment,
  isTransfer,
  monthTitle,
  type Expense,
} from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

type Row = { entry: Expense; effect: number; after: number };

export default function AccountDetailScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, expenses, currencySymbol: sym, deleteExpense } = useStore();
  const account = accounts.find((a) => a.id === id);
  const nameOf = (accountId?: string) => accounts.find((a) => a.id === accountId)?.name ?? '?';

  const { balance, sections } = useMemo(() => {
    if (!account) return { balance: 0, sections: [] as { title: string; data: Row[] }[] };
    // Oldest first to work out the running balance, then show newest first.
    const touching = expenses
      .map((entry) => ({ entry, effect: effectOn(entry, account.id) }))
      .filter((r) => r.effect !== 0)
      .sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.entry.createdAt - b.entry.createdAt);
    const rows: Row[] = [];
    for (const r of touching) {
      const before = rows.length ? rows[rows.length - 1].after : account.startingBalance;
      rows.push({ ...r, after: Math.round((before + r.effect) * 100) / 100 });
    }
    const byMonth = new Map<string, Row[]>();
    for (const r of [...rows].reverse()) {
      const key = r.entry.date.slice(0, 7);
      byMonth.set(key, [...(byMonth.get(key) ?? []), r]);
    }
    return {
      balance: accountBalance(account, expenses),
      sections: [...byMonth].map(([month, data]) => ({ title: monthTitle(month), data })),
    };
  }, [account, expenses]);

  if (!account) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: c.background }]}>
        <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>This account was deleted.</Text>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={[type.labelLg, { color: c.primary }]}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const title = (e: Expense) => {
    if (isAdjustment(e)) return 'Balance adjustment';
    if (isTransfer(e)) return e.accountId === account.id ? `Transfer to ${nameOf(e.toAccountId)}` : `Transfer from ${nameOf(e.accountId)}`;
    return e.note || CATEGORY_INFO[e.category].label;
  };

  const open = (e: Expense) => {
    if (!isAdjustment(e)) {
      router.push({ pathname: '/add', params: { id: e.id } });
      return;
    }
    Alert.alert('Delete this adjustment?', `The balance changes by ${formatMoney(-e.amount, sym)}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteExpense(e.id) },
    ]);
  };

  const header = (
    <Card style={styles.balanceCard}>
      <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Balance</Text>
      <Text style={[type.displayLg, { color: balance < 0 ? c.error : c.onSurface }]}>{formatMoney(balance, sym)}</Text>
      <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
        {ACCOUNT_TYPE_INFO[account.type].emoji} {ACCOUNT_TYPE_INFO[account.type].label} · started at{' '}
        {formatMoney(account.startingBalance, sym)}
      </Text>
      <Pressable
        onPress={() => router.push({ pathname: '/adjust-balance', params: { id: account.id } })}
        style={({ pressed }) => [styles.adjust, { borderColor: c.outlineVariant }, pressed && { backgroundColor: c.surfaceContainer }]}
      >
        <Text style={[type.labelLg, { color: c.primary }]}>Adjust balance</Text>
      </Pressable>
    </Card>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text numberOfLines={1} style={[type.titleLg, { color: c.onSurface, flex: 1 }]}>
          {account.name}
        </Text>
        <IconButton name="edit" label="Edit account" onPress={() => router.push({ pathname: '/account', params: { id: account.id } })} />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(r) => r.entry.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={[type.bodyMd, styles.emptyText, { color: c.onSurfaceVariant }]}>
            No entries in this account yet. Pick it on the Add screen to see them here.
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[type.labelLg, styles.sectionHeader, { color: c.onSurfaceVariant }]}>{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => (
          <Pressable
            onPress={() => open(item.entry)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: pressed ? c.surfaceContainer : c.surface },
              index === 0 && styles.rowFirst,
              index === section.data.length - 1 && styles.rowLast,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
            ]}
          >
            <CategoryBadge category={item.entry.category} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
                {title(item.entry)}
              </Text>
              <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>
                {dayLabel(item.entry.date)}
                {item.entry.recurringId ? ' · 🔁' : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[type.titleMd, { color: item.effect > 0 ? c.primary : c.onSurface, fontVariant: ['tabular-nums'] }]}>
                {item.effect > 0 ? '+' : ''}
                {formatMoney(item.effect, sym)}
              </Text>
              <Text style={[type.labelMd, { color: c.onSurfaceVariant, fontVariant: ['tabular-nums'] }]}>
                {formatMoney(item.after, sym)}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  list: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  balanceCard: { padding: space.xl, gap: space.xs },
  adjust: {
    marginTop: space.md,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: { marginTop: space.xxl, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  emptyText: { marginTop: space.xxl, textAlign: 'center', paddingHorizontal: space.xl },
});
