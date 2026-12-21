import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EntryRow } from '../components/EntryRow';
import { Icon } from '../components/Icon';
import { Card, CategoryBadge, IconButton } from '../components/ui';
import { formatMoney, monthName, monthTitle, shiftMonth, toMonthKey } from '../data';
import { buildReport, reportFileName } from '../report';
import { changeSentence, reportHtml } from '../reportHtml';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

/** A4 at 72 points per inch. */
const PAGE = { width: 595, height: 842 };

export default function ReportScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ month?: string }>();
  const { expenses, accounts, goals, monthlyBudget, categoryBudgets, categoryInfo, currencySymbol: sym } = useStore();
  const currentMonth = toMonthKey(new Date());
  const [month, setMonth] = useState(params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : currentMonth);
  const [sharing, setSharing] = useState(false);

  const report = useMemo(
    () => buildReport({ entries: expenses, month, monthlyBudget, categoryBudgets, goals }),
    [expenses, month, monthlyBudget, categoryBudgets, goals],
  );
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '';
  const empty = report.entryCount === 0;

  const share = async () => {
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing unavailable', 'This device cannot share files.');
        return;
      }
      const html = reportHtml(report, { symbol: sym, categoryInfo, accountName });
      const { uri } = await Print.printToFileAsync({ html, ...PAGE });
      // Give the PDF a readable name instead of the random one it's printed to.
      const pdf = new File(uri);
      await pdf.move(new File(Paths.cache, reportFileName(month)), { overwrite: true });
      await Sharing.shareAsync(pdf.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Spendly report: ${monthTitle(month)}` });
    } catch (e) {
      Alert.alert('Could not create the PDF', e instanceof Error ? e.message : String(e));
    } finally {
      setSharing(false);
    }
  };

  const change = changeSentence(report, sym);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text style={[type.titleLg, { color: c.onSurface, flex: 1 }]}>Monthly report</Text>
      </View>
      <View style={styles.monthBar}>
        <IconButton name="chevron_left" label="Previous month" onPress={() => setMonth((m) => shiftMonth(m, -1))} />
        <Text style={[type.titleMd, { color: c.onSurface }]}>{monthTitle(month)}</Text>
        {month < currentMonth ? (
          <IconButton name="chevron_right" label="Next month" onPress={() => setMonth((m) => shiftMonth(m, 1))} />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {empty ? (
          <View style={styles.empty}>
            <Icon name="bar_chart" size={40} color={c.outline} />
            <Text style={[type.titleMd, { color: c.onSurface }]}>Nothing recorded in {monthTitle(month)}</Text>
          </View>
        ) : (
          <>
            <Card style={styles.summary}>
              <View style={styles.kpis}>
                {[
                  { label: 'Income', value: formatMoney(report.income, sym), color: c.primary },
                  { label: 'Spent', value: formatMoney(report.spent, sym), color: c.onSurface },
                  {
                    label: 'Net',
                    value: `${report.net > 0 ? '+' : ''}${formatMoney(report.net, sym)}`,
                    color: report.net >= 0 ? c.primary : c.error,
                  },
                ].map((k) => (
                  <View key={k.label} style={{ flex: 1 }}>
                    <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{k.label}</Text>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={[type.titleMd, { color: k.color }]}>
                      {k.value}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={[styles.divider, { backgroundColor: c.outlineVariant }]} />
              {report.savingsRate != null && report.savingsRate > 0 && (
                <Text style={[type.bodyMd, { color: c.onSurface }]}>
                  You kept {Math.round(report.savingsRate * 100)}% of your income.
                </Text>
              )}
              <Text style={[type.bodyMd, { color: c.onSurface }]}>
                {formatMoney(report.dailyAverage, sym)} a day on average
                {report.inProgress ? ` over the ${report.days} days so far` : ''}.
              </Text>
              {change !== '' && (
                <Text style={[type.bodyMd, { color: c.onSurface }]}>
                  Spending: {change}
                </Text>
              )}
            </Card>

            {report.topCategories.length > 0 && (
              <>
                <Text style={[type.titleMd, styles.sectionTitle, { color: c.onSurface }]}>Where the money went</Text>
                <Card>
                  {report.topCategories.map((row, i) => (
                    <View
                      key={row.id}
                      style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }]}
                    >
                      <CategoryBadge category={row.id} size={36} />
                      <View style={{ flex: 1, gap: space.xs }}>
                        <View style={styles.rowTop}>
                          <Text style={[type.titleMd, { color: c.onSurface, flex: 1 }]}>{categoryInfo(row.id).label}</Text>
                          <Text style={[type.titleMd, { color: c.onSurface }]}>{formatMoney(row.amount, sym, true)}</Text>
                          <Text style={[type.labelMd, styles.pct, { color: c.onSurfaceVariant }]}>{Math.round(row.share * 100)}%</Text>
                        </View>
                        <View style={[styles.track, { backgroundColor: c.surfaceContainer }]}>
                          <View style={[styles.fill, { width: `${row.share * 100}%`, backgroundColor: categoryInfo(row.id).color }]} />
                        </View>
                      </View>
                    </View>
                  ))}
                  {report.otherCategories > 0 && (
                    <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }]}>
                      <Text style={[type.bodyMd, { color: c.onSurfaceVariant, flex: 1 }]}>Everything else</Text>
                      <Text style={[type.titleMd, { color: c.onSurface }]}>{formatMoney(report.otherCategories, sym, true)}</Text>
                    </View>
                  )}
                </Card>
              </>
            )}

            {report.biggest.length > 0 && (
              <>
                <Text style={[type.titleMd, styles.sectionTitle, { color: c.onSurface }]}>Biggest expenses</Text>
                <View>
                  {report.biggest.map((e, i) => (
                    <EntryRow key={e.id} item={e} first={i === 0} last={i === report.biggest.length - 1} />
                  ))}
                </View>
              </>
            )}

            {(report.budget.total != null || report.budget.overCategories.length > 0) && (
              <>
                <Text style={[type.titleMd, styles.sectionTitle, { color: c.onSurface }]}>Budget</Text>
                <Card style={styles.textCard}>
                  {report.budget.total != null && (
                    <Text style={[type.bodyMd, { color: report.spent > report.budget.total ? c.error : c.onSurface }]}>
                      {report.spent <= report.budget.total
                        ? `${formatMoney(report.spent, sym)} of your ${formatMoney(report.budget.total, sym, true)} budget used (${Math.round(
                            (report.spent / report.budget.total) * 100,
                          )}%).`
                        : `Over your ${formatMoney(report.budget.total, sym, true)} budget by ${formatMoney(report.spent - report.budget.total, sym)}.`}
                    </Text>
                  )}
                  {report.budget.overCategories.map((o) => (
                    <Text key={o.id} style={[type.bodyMd, { color: c.error }]}>
                      {categoryInfo(o.id).label} went over its {formatMoney(o.budget, sym, true)} budget by{' '}
                      {formatMoney(o.spent - o.budget, sym)}.
                    </Text>
                  ))}
                </Card>
              </>
            )}
          </>
        )}

        {report.goals.list.length > 0 && (
          <>
            <Text style={[type.titleMd, styles.sectionTitle, { color: c.onSurface }]}>Savings goals</Text>
            <Card>
              {report.goals.list.map(({ goal, saved, addedThisMonth }, i) => (
                <View
                  key={goal.id}
                  style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }]}
                >
                  <CategoryBadge info={goal} size={36} />
                  <View style={{ flex: 1, gap: space.xs }}>
                    <View style={styles.rowTop}>
                      <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface, flex: 1 }]}>
                        {goal.name}
                      </Text>
                      <Text style={[type.labelLg, { color: addedThisMonth > 0 ? c.primary : c.onSurfaceVariant }]}>
                        {addedThisMonth === 0
                          ? 'Nothing added'
                          : `${addedThisMonth > 0 ? '+' : ''}${formatMoney(addedThisMonth, sym)} in ${monthName(month)}`}
                      </Text>
                    </View>
                    <View style={[styles.track, { backgroundColor: c.surfaceContainer }]}>
                      <View
                        style={[styles.fill, { width: `${Math.min(Math.max(saved / goal.target, 0), 1) * 100}%`, backgroundColor: goal.color }]}
                      />
                    </View>
                    <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>
                      {formatMoney(saved, sym)} of {formatMoney(goal.target, sym, true)}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>

      {!empty && (
        <View style={styles.bottom}>
          <Pressable
            onPress={share}
            disabled={sharing}
            style={[styles.share, { backgroundColor: c.primary, opacity: sharing ? 0.7 : 1 }]}
            accessibilityRole="button"
          >
            {sharing ? <ActivityIndicator color={c.onPrimary} /> : <Icon name="ios_share" size={20} color={c.onPrimary} />}
            <Text style={[type.titleMd, { color: c.onPrimary }]}>Share as PDF</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingTop: space.md },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  summary: { padding: space.xl, gap: space.sm },
  kpis: { flexDirection: 'row', gap: space.md },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xs },
  sectionTitle: { marginTop: space.xxl, marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pct: { width: 36, textAlign: 'right' },
  track: { height: 6, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  textCard: { padding: space.lg, gap: space.sm },
  empty: { alignItems: 'center', gap: space.sm, paddingTop: space.xxxl * 1.5 },
  bottom: { paddingHorizontal: space.page, paddingVertical: space.md },
  share: { height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
