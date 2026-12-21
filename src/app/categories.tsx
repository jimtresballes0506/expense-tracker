import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { Card, CategoryBadge, IconButton } from '../components/ui';
import { categoriesFor, type CategoryKind } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

const TABS: { kind: CategoryKind; label: string }[] = [
  { kind: 'expense', label: 'Expense' },
  { kind: 'income', label: 'Income' },
];

const plural = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default function CategoriesScreen() {
  const c = useColors();
  const { categories, categoryInfo, expenses } = useStore();
  const [kind, setKind] = useState<CategoryKind>('expense');

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expenses) m.set(e.category, (m.get(e.category) ?? 0) + 1);
    return m;
  }, [expenses]);
  const list = categoriesFor(kind, categories);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <IconButton name="arrow_back" label="Back" onPress={() => router.back()} />
        <Text style={[type.titleLg, { color: c.onSurface }]}>Categories</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.segment, { backgroundColor: c.surfaceContainer }]} accessibilityRole="radiogroup">
          {TABS.map((t) => {
            const selected = t.kind === kind;
            return (
              <Pressable
                key={t.kind}
                onPress={() => setKind(t.kind)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.segmentItem, selected && { backgroundColor: c.surface }]}
              >
                <Text style={[type.labelLg, { color: selected ? c.onSurface : c.onSurfaceVariant }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Card>
          {list.map((id, i) => (
            <Pressable
              key={id}
              onPress={() => router.push({ pathname: '/category-edit', params: { id } })}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: c.surfaceContainer },
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant },
              ]}
            >
              <CategoryBadge category={id} size={40} />
              <Text numberOfLines={1} style={[type.titleMd, { color: c.onSurface, flex: 1 }]}>
                {categoryInfo(id).label}
              </Text>
              <Text style={[type.labelMd, { color: c.onSurfaceVariant }]}>{plural(counts.get(id) ?? 0)}</Text>
              <Icon name="chevron_right" size={20} color={c.outline} />
            </Pressable>
          ))}
        </Card>

        <Pressable
          onPress={() => router.push({ pathname: '/category-edit', params: { kind } })}
          style={[styles.add, { backgroundColor: c.primary }]}
          accessibilityRole="button"
        >
          <Icon name="add" size={20} color={c.onPrimary} />
          <Text style={[type.titleMd, { color: c.onPrimary }]}>{kind === 'income' ? 'Add income category' : 'Add expense category'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.md },
  content: { paddingHorizontal: space.page, paddingBottom: space.xxxl, paddingTop: space.sm, gap: space.lg },
  segment: { flexDirection: 'row', alignSelf: 'center', borderRadius: radius.full, padding: 3 },
  segmentItem: { paddingHorizontal: space.xl, paddingVertical: space.sm, borderRadius: radius.full },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  add: { height: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
