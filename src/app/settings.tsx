import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { Card, IconButton, SectionLabel } from '../components/ui';
import { CATEGORY_INFO, CURRENCIES, type ThemePref } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export default function SettingsScreen() {
  const c = useColors();
  const { currency, currencySymbol, setCurrency, theme, setTheme, expenses } = useStore();
  const [pickingCurrency, setPickingCurrency] = useState(false);

  const exportCsv = async () => {
    if (expenses.length === 0) {
      Alert.alert('Nothing to export', 'Add an expense first.');
      return;
    }
    const rows = [...expenses]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [e.date, CATEGORY_INFO[e.category].label, csvCell(e.note), e.amount.toFixed(2)].join(','));
    const csv = [`date,category,note,amount_${currency}`, ...rows].join('\n');
    await Share.share({ message: csv, title: 'Spendly expenses.csv' });
  };

  const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text style={[type.titleLg, { color: c.onSurface }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel>Preferences</SectionLabel>
        <Card>
          <Pressable style={styles.row} onPress={() => setPickingCurrency((v) => !v)}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Currency</Text>
            <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>
              {currency} {currencySymbol}
            </Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
          {pickingCurrency &&
            CURRENCIES.map((cur) => (
              <Pressable
                key={cur.code}
                style={[styles.row, styles.subRow, divider]}
                onPress={() => {
                  setCurrency(cur.code);
                  setPickingCurrency(false);
                }}
              >
                <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>
                  {cur.code} {cur.symbol}
                </Text>
                {cur.code === currency && <Icon name="check" size={20} color={c.primary} />}
              </Pressable>
            ))}
          <View style={[styles.row, divider]}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Theme</Text>
            <View style={[styles.segment, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
              {THEMES.map((t) => {
                const selected = t.value === theme;
                return (
                  <Pressable
                    key={t.value}
                    onPress={() => setTheme(t.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={[styles.segmentItem, selected && { backgroundColor: c.surface }]}
                  >
                    <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>

        <SectionLabel>Categories</SectionLabel>
        <Card>
          <Pressable style={styles.row} onPress={() => router.navigate('/budgets')}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Edit category budgets</Text>
            <Icon name="chevron_right" size={20} color={c.outline} />
          </Pressable>
        </Card>

        <SectionLabel>Data</SectionLabel>
        <Card>
          <Pressable style={styles.row} onPress={exportCsv}>
            <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>Export to CSV</Text>
            <Icon name="ios_share" size={20} color={c.onSurfaceVariant} />
          </Pressable>
        </Card>

        <Text style={[type.labelMd, { color: c.outline, textAlign: 'center', marginTop: space.xxl }]}>Spendly v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingHorizontal: space.lg },
  subRow: { paddingLeft: space.xxl },
  segment: { flexDirection: 'row', borderRadius: radius.sm, padding: 2 },
  segmentItem: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.sm - 2 },
});
