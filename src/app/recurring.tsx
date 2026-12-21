import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { Card, CategoryBadge, IconButton } from '../components/ui';
import { CATEGORY_INFO, dayLabel, formatMoney } from '../data';
import { describeSchedule } from '../recurring';
import { useStore } from '../store';
import { space, type, useColors } from '../theme';

export default function RecurringScreen() {
  const c = useColors();
  const { recurring, accounts, currencySymbol: sym } = useStore();
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '';
  const rules = [...recurring].sort((a, b) => Number(a.paused) - Number(b.paused) || a.nextDate.localeCompare(b.nextDate));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text style={[type.titleLg, { color: c.onSurface }]}>Recurring</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {rules.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="repeat" size={40} color={c.outline} />
            <Text style={[type.titleMd, { color: c.onSurface }]}>No recurring entries</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant, textAlign: 'center' }]}>
              When you add an expense, income or transfer, set Repeat to weekly, monthly or yearly and Spendly adds it
              for you on schedule.
            </Text>
          </View>
        ) : (
          <Card>
            {rules.map((r, i) => {
              const t = r.template;
              const income = t.kind === 'income';
              const transfer = t.kind === 'transfer';
              const where = transfer ? `${accountName(t.accountId)} → ${accountName(t.toAccountId)}` : accountName(t.accountId);
              return (
                <Pressable
                  key={r.id}
                  onPress={() => router.push({ pathname: '/recurring-edit', params: { id: r.id } })}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: c.surfaceContainer },
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
                    r.paused && { opacity: 0.55 },
                  ]}
                >
                  <CategoryBadge category={t.category} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface }]}>
                      {t.note || CATEGORY_INFO[t.category].label}
                    </Text>
                    <Text numberOfLines={1} style={[type.labelMd, { color: c.onSurfaceVariant }]}>
                      {describeSchedule(r.frequency, r.nextDate, r.anchorDay)} · {where}
                    </Text>
                    <Text style={[type.labelMd, { color: r.paused ? c.warning : c.onSurfaceVariant }]}>
                      {r.paused ? 'Paused' : `Next: ${dayLabel(r.nextDate)}`}
                    </Text>
                  </View>
                  <Text
                    style={[
                      type.titleMd,
                      { color: income ? c.primary : transfer ? c.onSurfaceVariant : c.onSurface, fontVariant: ['tabular-nums'] },
                    ]}
                  >
                    {income ? '+' : ''}
                    {formatMoney(t.amount, sym)}
                  </Text>
                  <Icon name="chevron_right" size={20} color={c.outline} />
                </Pressable>
              );
            })}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl, paddingTop: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  empty: { alignItems: 'center', gap: space.sm, paddingTop: space.xxxl * 2, paddingHorizontal: space.xl },
});
