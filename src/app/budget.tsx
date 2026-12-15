import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '../components/ui';
import { CATEGORIES, CATEGORY_INFO, type Category } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function BudgetEditScreen() {
  const c = useColors();
  const { key } = useLocalSearchParams<{ key?: string }>();
  const { monthlyBudget, categoryBudgets, currencySymbol, setMonthlyBudget, setCategoryBudget } = useStore();
  const category = CATEGORIES.includes(key as Category) ? (key as Category) : null;
  const current = category ? categoryBudgets[category] : monthlyBudget;
  const [text, setText] = useState(current != null ? String(current) : '');

  const value = Number(text.replace(/,/g, ''));
  const valid = text.trim() !== '' && Number.isFinite(value) && value > 0;

  const apply = (amount: number | null) => {
    if (category) setCategoryBudget(category, amount);
    else setMonthlyBudget(amount);
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>
          {category ? `${CATEGORY_INFO[category].label} budget` : 'Monthly budget'}
        </Text>
        <IconButton name="close" label="Close" onPress={() => router.back()} />
      </View>

      <View style={styles.body}>
        <View style={[styles.inputWrap, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.headlineLg, { color: c.onSurfaceVariant }]}>{currencySymbol}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            autoFocus
            placeholder="0"
            placeholderTextColor={c.outline}
            style={[type.headlineLg, styles.input, { color: c.onSurface }]}
            accessibilityLabel="Budget amount"
          />
        </View>
        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>Per month. Resets on the 1st.</Text>

        <Pressable
          disabled={!valid}
          onPress={() => apply(Math.round(value * 100) / 100)}
          style={[styles.button, { backgroundColor: valid ? c.primary : c.surfaceContainer }]}
        >
          <Text style={[type.labelLg, { color: valid ? c.onPrimary : c.outline }]}>Save</Text>
        </Pressable>
        {current != null && (
          <Pressable onPress={() => apply(null)} style={styles.button}>
            <Text style={[type.labelLg, { color: c.error }]}>Remove budget</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.page,
    paddingRight: space.md,
    paddingVertical: space.md,
  },
  body: { paddingHorizontal: space.page, gap: space.md, paddingTop: space.lg },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    height: 64,
  },
  input: { flex: 1, height: '100%' },
  button: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
