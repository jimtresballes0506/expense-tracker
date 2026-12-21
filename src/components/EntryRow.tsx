import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMoney, isAdjustment, isIncome, isTransfer, type Expense } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';
import { CategoryBadge } from './ui';

/** One entry in a day's list (Home, Search). Tapping opens it for editing; adjustments open their account. */
export function EntryRow({ item, first, last }: { item: Expense; first: boolean; last: boolean }) {
  const c = useColors();
  const { accounts, currencySymbol: sym, categoryInfo } = useStore();
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '';

  const base = isAdjustment(item)
    ? accountName(item.accountId)
    : isTransfer(item)
      ? `${accountName(item.accountId) || '?'} → ${accountName(item.toAccountId) || '?'}`
      : accounts.length > 1
        ? `${categoryInfo(item.category).label} · ${accountName(item.accountId)}`
        : categoryInfo(item.category).label;
  const subtitle = item.recurringId ? `${base} · 🔁` : base;

  return (
    <Pressable
      onPress={() =>
        isAdjustment(item)
          ? router.push({ pathname: '/account-detail', params: { id: item.accountId ?? '' } })
          : router.push({ pathname: '/add', params: { id: item.id } })
      }
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? c.surfaceContainer : c.surface },
        first && styles.rowFirst,
        last && styles.rowLast,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
      ]}
    >
      <CategoryBadge category={item.category} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
          {item.note || categoryInfo(item.category).label}
        </Text>
        <Text numberOfLines={1} style={[type.labelMd, { color: c.onSurfaceVariant }]}>
          {subtitle}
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
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowFirst: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
});
