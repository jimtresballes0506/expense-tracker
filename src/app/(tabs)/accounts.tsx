import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../../components/Icon';
import { Card } from '../../components/ui';
import { accountBalance, ACCOUNT_TYPE_INFO, formatMoney } from '../../data';
import { useStore } from '../../store';
import { radius, space, type, useColors } from '../../theme';

export default function AccountsScreen() {
  const c = useColors();
  const { accounts, expenses, currencySymbol: sym } = useStore();

  const rows = useMemo(() => accounts.map((a) => ({ account: a, balance: accountBalance(a, expenses) })), [accounts, expenses]);
  const total = rows.reduce((t, r) => t + r.balance, 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <Text style={[type.headlineLg, styles.title, { color: c.onSurface }]}>Accounts</Text>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.total}>
          <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Total balance</Text>
          <Text style={[type.displayLg, { color: total < 0 ? c.error : c.onSurface }]}>{formatMoney(total, sym)}</Text>
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
            Across {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
          </Text>
        </Card>

        <Card style={{ marginTop: space.xxl }}>
          {rows.map(({ account, balance }, i) => (
            <Pressable
              key={account.id}
              onPress={() => router.push({ pathname: '/account-detail', params: { id: account.id } })}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: c.surfaceContainer },
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
              ]}
            >
              <View style={[styles.badge, { backgroundColor: c.surfaceContainer }]}>
                <Text style={{ fontSize: 20 }}>{ACCOUNT_TYPE_INFO[account.type].emoji}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
                  {account.name}
                </Text>
                <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{ACCOUNT_TYPE_INFO[account.type].label}</Text>
              </View>
              <Text style={[type.titleMd, { color: balance < 0 ? c.error : c.onSurface, fontVariant: ['tabular-nums'] }]}>
                {formatMoney(balance, sym)}
              </Text>
              <Icon name="chevron_right" size={20} color={c.outline} />
            </Pressable>
          ))}
        </Card>

        <Pressable
          onPress={() => router.push('/account')}
          style={({ pressed }) => [styles.addButton, { borderColor: c.outlineVariant }, pressed && { backgroundColor: c.surfaceContainer }]}
        >
          <Icon name="add" size={20} color={c.primary} />
          <Text style={[type.labelLg, { color: c.primary }]}>Add account</Text>
        </Pressable>
        <Text style={[type.bodyMd, styles.footnote, { color: c.onSurfaceVariant }]}>
          Balances update from the starting balance as you add income, expenses and transfers.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: space.page, paddingTop: space.xxl, paddingBottom: space.lg },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  total: { padding: space.xl, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    height: 52,
    marginTop: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  footnote: { marginTop: space.md, paddingHorizontal: space.xs },
});
