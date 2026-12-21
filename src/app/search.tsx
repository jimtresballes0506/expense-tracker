import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Calendar } from '../components/Calendar';
import { EntryRow } from '../components/EntryRow';
import { Icon } from '../components/Icon';
import { Card, IconButton } from '../components/ui';
import { categoriesFor, dayLabel, formatMoney, toDateKey, type CategoryKind, type EntryKind } from '../data';
import {
  activeFilterCount,
  emptyFilters,
  groupByDay,
  PERIODS,
  searchEntries,
  totalsOf,
  type Period,
  type SearchFilters,
} from '../search';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const KINDS: { kind: EntryKind; label: string }[] = [
  { kind: 'expense', label: 'Expense' },
  { kind: 'income', label: 'Income' },
  { kind: 'transfer', label: 'Transfer' },
  { kind: 'adjustment', label: 'Adjustment' },
];

type Panel = 'type' | 'category' | 'account' | 'date' | 'from' | 'to';

const isDate = (v?: string): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export default function SearchScreen() {
  const c = useColors();
  // Opened from Stats with a category and month already picked.
  const params = useLocalSearchParams<{ category?: string; from?: string; to?: string }>();
  const { expenses, accounts, categories, categoryInfo, currencySymbol: sym } = useStore();

  const [filters, setFilters] = useState<SearchFilters>(() => {
    const f = emptyFilters();
    if (params.category) f.categoryIds = [params.category];
    if (isDate(params.from) && isDate(params.to)) Object.assign(f, { period: 'custom', from: params.from, to: params.to });
    return f;
  });
  const [panel, setPanel] = useState<Panel | null>(null);
  const update = (changes: Partial<SearchFilters>) => setFilters((f) => ({ ...f, ...changes }));
  const openPanel = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  const results = useMemo(
    () =>
      searchEntries(expenses, filters, {
        categoryLabel: (id) => categoryInfo(id).label,
        accountName: (id) => accounts.find((a) => a.id === id)?.name ?? '',
      }),
    [expenses, filters, accounts, categoryInfo],
  );
  const totals = totalsOf(results);
  const sections = useMemo(
    () =>
      groupByDay(results).map((day) => {
        const parts = [day.spent > 0 && formatMoney(day.spent, sym), day.income > 0 && `+${formatMoney(day.income, sym)}`].filter(Boolean);
        return { title: parts.length ? `${dayLabel(day.date)} · ${parts.join(' · ')}` : dayLabel(day.date), data: day.data };
      }),
    [results, sym],
  );

  // Categories offered for the picked types (both lists when no type is picked).
  const categoryKinds: CategoryKind[] =
    filters.kinds.length === 0
      ? ['expense', 'income']
      : (['expense', 'income'] as const).filter((k) => filters.kinds.includes(k));
  const setKinds = (kinds: EntryKind[]) => {
    // Drop picked categories that no longer fit the types, so nothing is filtered out invisibly.
    const allowed = new Set(
      (kinds.length === 0 ? ['expense', 'income'] : kinds).flatMap((k) =>
        k === 'expense' || k === 'income' ? categoriesFor(k, categories) : [],
      ),
    );
    update({ kinds, categoryIds: filters.categoryIds.filter((id) => allowed.has(id)) });
  };

  const today = toDateKey(new Date());
  const periodLabel =
    filters.period === 'custom'
      ? `${dayLabel(filters.from)} – ${dayLabel(filters.to)}`
      : PERIODS.find((p) => p.key === filters.period)!.label;
  /** "Type" when nothing is picked, the name when one is, "3 types" when several are. */
  const summary = (ids: string[], name: (id: string) => string, none: string, many: string) =>
    ids.length === 0 ? none : ids.length === 1 ? name(ids[0]) : `${ids.length} ${many}`;

  const bar: { panel: Panel; label: string; on: boolean }[] = [
    {
      panel: 'type',
      label: summary(filters.kinds, (k) => KINDS.find((x) => x.kind === k)!.label, 'Type', 'types'),
      on: filters.kinds.length > 0,
    },
    {
      panel: 'category',
      label: summary(filters.categoryIds, (id) => categoryInfo(id).label, 'Category', 'categories'),
      on: filters.categoryIds.length > 0,
    },
    {
      panel: 'account',
      label: summary(filters.accountIds, (id) => accounts.find((a) => a.id === id)?.name ?? '', 'Account', 'accounts'),
      on: filters.accountIds.length > 0,
    },
    { panel: 'date', label: filters.period === 'all' ? 'Date' : periodLabel, on: filters.period !== 'all' },
  ];

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      style={[styles.chip, { backgroundColor: selected ? c.primary : c.surfaceContainer }]}
    >
      <Text style={[type.labelLg, { color: selected ? c.onPrimary : c.onSurface }]}>{label}</Text>
    </Pressable>
  );
  const wrap = (children: ReactNode) => <View style={styles.wrap}>{children}</View>;

  const dateRow = (which: 'from' | 'to') => (
    <Pressable
      onPress={() => openPanel(which)}
      style={[styles.dateRow, { borderColor: panel === which ? c.primary : c.outlineVariant, backgroundColor: c.surface }]}
      accessibilityRole="button"
    >
      <Text style={[type.labelLg, { color: c.onSurfaceVariant, width: 44 }]}>{which === 'from' ? 'From' : 'To'}</Text>
      <Text style={[type.bodyLg, { color: c.onSurface, flex: 1 }]}>{dayLabel(filters[which])}</Text>
      <Icon name="calendar_today" size={18} color={c.onSurfaceVariant} />
    </Pressable>
  );

  const panelBody = () => {
    switch (panel) {
      case 'type':
        return wrap(KINDS.map((k) => chip(k.kind, k.label, filters.kinds.includes(k.kind), () => setKinds(toggle(filters.kinds, k.kind)))));
      case 'category':
        return categoryKinds.length === 0 ? (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>Transfers and adjustments have no category.</Text>
        ) : (
          categoryKinds.map((k) => (
            <View key={k} style={{ gap: space.sm }}>
              {categoryKinds.length > 1 && (
                <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{k === 'income' ? 'Income' : 'Expense'}</Text>
              )}
              {wrap(
                categoriesFor(k, categories).map((id) =>
                  chip(id, `${categoryInfo(id).emoji} ${categoryInfo(id).label}`, filters.categoryIds.includes(id), () =>
                    update({ categoryIds: toggle(filters.categoryIds, id) }),
                  ),
                ),
              )}
            </View>
          ))
        );
      case 'account':
        return wrap(
          accounts.map((a) => chip(a.id, a.name, filters.accountIds.includes(a.id), () => update({ accountIds: toggle(filters.accountIds, a.id) }))),
        );
      case 'date':
      case 'from':
      case 'to':
        return (
          <>
            {wrap(PERIODS.map((p) => chip(p.key, p.label, filters.period === p.key, () => update({ period: p.key as Period }))))}
            {filters.period === 'custom' && (
              <View style={{ gap: space.sm }}>
                {dateRow('from')}
                {panel === 'from' && (
                  <Calendar
                    value={filters.from}
                    maxDate={today}
                    onChange={(from) => {
                      update({ from });
                      setPanel('date');
                    }}
                  />
                )}
                {dateRow('to')}
                {panel === 'to' && (
                  <Calendar
                    value={filters.to}
                    maxDate={today}
                    onChange={(to) => {
                      update({ to });
                      setPanel('date');
                    }}
                  />
                )}
              </View>
            )}
          </>
        );
      default:
        return null;
    }
  };

  const filtersOn = activeFilterCount(filters) > 0;
  const barPanel = panel === 'from' || panel === 'to' ? 'date' : panel;

  const header = (
    <View style={{ gap: space.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bar} keyboardShouldPersistTaps="handled">
        {bar.map((b) => {
          const open = barPanel === b.panel;
          return (
            <Pressable
              key={b.panel}
              onPress={() => openPanel(b.panel)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={[
                styles.filter,
                {
                  backgroundColor: b.on ? c.primaryContainer : c.surface,
                  borderColor: open ? c.primary : b.on ? c.primaryContainer : c.outlineVariant,
                },
              ]}
            >
              <Text numberOfLines={1} style={[type.labelLg, { color: b.on ? c.primary : c.onSurface, maxWidth: 180 }]}>
                {b.label}
              </Text>
              <Icon name={open ? 'expand_less' : 'expand_more'} size={18} color={b.on ? c.primary : c.onSurfaceVariant} />
            </Pressable>
          );
        })}
        {filtersOn && (
          <Pressable
            onPress={() => {
              setFilters((f) => ({ ...emptyFilters(), query: f.query }));
              setPanel(null);
            }}
            style={styles.clear}
            accessibilityRole="button"
          >
            <Text style={[type.labelLg, { color: c.primary }]}>Clear filters</Text>
          </Pressable>
        )}
      </ScrollView>

      {panel && <Card style={styles.panel}>{panelBody()}</Card>}

      <Card style={styles.totals}>
        <View style={styles.total}>
          <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>Entries</Text>
          <Text style={[type.titleMd, { color: c.onSurface }]}>{totals.count}</Text>
        </View>
        <View style={styles.total}>
          <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>Spent</Text>
          <Text style={[type.titleMd, { color: c.onSurface }]}>{formatMoney(totals.spent, sym)}</Text>
        </View>
        <View style={styles.total}>
          <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>Income</Text>
          <Text style={[type.titleMd, { color: c.primary }]}>{formatMoney(totals.income, sym)}</Text>
        </View>
      </Card>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <View style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Icon name="search" size={20} color={c.onSurfaceVariant} />
          <TextInput
            value={filters.query}
            onChangeText={(query) => update({ query })}
            placeholder="Search notes, categories, amounts"
            placeholderTextColor={c.outline}
            autoFocus={!params.category}
            returnKeyType="search"
            style={[type.bodyLg, styles.input, { color: c.onSurface }]}
            accessibilityLabel="Search"
          />
          {filters.query !== '' && (
            <Pressable onPress={() => update({ query: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <Icon name="close" size={18} color={c.onSurfaceVariant} />
            </Pressable>
          )}
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Icon name="search" size={40} color={c.outline} />
            <Text style={[type.titleMd, { color: c.onSurface }]}>No matching entries</Text>
            <Text style={[type.bodyMd, { color: c.onSurfaceVariant, textAlign: 'center' }]}>
              {filtersOn ? 'Try fewer words or clear some filters.' : 'Try a different word or amount.'}
            </Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[type.labelLg, styles.sectionHeader, { color: c.onSurfaceVariant }]}>{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => <EntryRow item={item} first={index === 0} last={index === section.data.length - 1} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.md, paddingRight: space.page, paddingVertical: space.md },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 48,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space.lg,
  },
  input: { flex: 1, height: '100%' },
  list: { paddingHorizontal: space.page, paddingBottom: space.xxxl },
  bar: { gap: space.sm, alignItems: 'center' },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  clear: { height: 36, justifyContent: 'center', paddingHorizontal: space.sm },
  panel: { padding: space.lg, gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { paddingHorizontal: space.lg, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingHorizontal: space.lg, borderWidth: 1, borderRadius: radius.md },
  totals: { flexDirection: 'row', padding: space.lg },
  total: { flex: 1, gap: 2 },
  sectionHeader: { marginTop: space.xxl, marginBottom: space.sm },
  empty: { alignItems: 'center', gap: space.sm, paddingTop: space.xxxl * 1.5, paddingHorizontal: space.xl },
});
