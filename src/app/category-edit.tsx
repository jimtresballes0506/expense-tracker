import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { CategoryBadge, IconButton } from '../components/ui';
import { CATEGORY_COLORS, CATEGORY_EMOJIS, nextCategoryColor, OTHER_CATEGORY, type CategoryKind } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function CategoryEditScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const { categories, expenses, recurring, saveCategory, deleteCategory } = useStore();
  const existing = params.id ? categories.find((cat) => cat.id === params.id) : undefined;
  const kind: CategoryKind = existing?.kind ?? (params.kind === 'income' ? 'income' : 'expense');
  const isOther = existing != null && OTHER_CATEGORY[existing.kind] === existing.id;

  const [name, setName] = useState(existing?.label ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? '🏷️');
  const [color, setColor] = useState(existing?.color ?? nextCategoryColor(kind, categories));

  const trimmed = name.trim();
  const duplicate = categories.some(
    (cat) => cat.id !== existing?.id && cat.kind === kind && cat.label.toLowerCase() === trimmed.toLowerCase(),
  );
  const valid = trimmed !== '' && !duplicate;
  // Keeps the emoji you already had selectable even if it isn't in the list.
  const emojis = CATEGORY_EMOJIS.includes(emoji) ? CATEGORY_EMOJIS : [emoji, ...CATEGORY_EMOJIS];

  const save = () => {
    if (!valid) return;
    if (saveCategory({ id: existing?.id, kind, label: trimmed, emoji, color }) === 'saved') router.back();
  };

  const remove = () => {
    if (!existing || isOther) return;
    const used = expenses.filter((e) => e.category === existing.id).length;
    const rules = recurring.filter((r) => r.template.category === existing.id).length;
    const moves = [used > 0 && `${used} ${used === 1 ? 'entry' : 'entries'}`, rules > 0 && `${rules} recurring`].filter(Boolean);
    Alert.alert(
      `Delete ${existing.label}?`,
      moves.length
        ? `${moves.join(' and ')} will move to Other. Its budget, if any, is removed.`
        : 'Nothing uses this category yet.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (deleteCategory(existing.id) === 'deleted') router.back();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>
          {existing ? 'Edit category' : kind === 'income' ? 'New income category' : 'New expense category'}
        </Text>
        <View style={{ flexDirection: 'row' }}>
          {existing && !isOther && <IconButton name="delete" label="Delete category" onPress={remove} />}
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <CategoryBadge info={{ emoji, color }} size={64} />
          <Text numberOfLines={1} style={[type.titleLg, { color: trimmed ? c.onSurface : c.outline, flex: 1 }]}>
            {trimmed || 'Category name'}
          </Text>
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={kind === 'income' ? 'e.g. Bonus, Rental, Side hustle' : 'e.g. Groceries, Coffee, Pets'}
          placeholderTextColor={c.outline}
          autoFocus={!existing}
          maxLength={24}
          style={[type.bodyLg, styles.input, { color: c.onSurface, backgroundColor: c.surface, borderColor: c.outlineVariant }]}
        />
        {duplicate && <Text style={[type.bodyMd, { color: c.error }]}>You already have a category with this name.</Text>}
        {isOther && (
          <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
            Entries from deleted categories move here, so this one can be renamed but not deleted.
          </Text>
        )}

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Icon</Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {emojis.map((e) => {
            const selected = e === emoji;
            return (
              <Pressable
                key={e}
                onPress={() => setEmoji(e)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={e}
                style={[
                  styles.emoji,
                  { backgroundColor: selected ? `${color}${c.categoryTint}` : c.surface, borderColor: selected ? color : c.outlineVariant },
                ]}
              >
                <Text style={styles.emojiText}>{e}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Color</Text>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {CATEGORY_COLORS.map((col) => {
            const selected = col === color;
            return (
              <Pressable
                key={col}
                onPress={() => setColor(col)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`Color ${col}`}
                style={[styles.swatch, { backgroundColor: col, borderColor: selected ? c.onSurface : 'transparent' }]}
              >
                {selected && <Icon name="check" size={18} color="#FFFFFF" />}
              </Pressable>
            );
          })}
        </View>

        <Pressable disabled={!valid} onPress={save} style={[styles.save, { backgroundColor: valid ? c.primary : c.surfaceContainer }]}>
          <Text style={[type.titleMd, { color: valid ? c.onPrimary : c.outline }]}>Save</Text>
        </Pressable>
      </ScrollView>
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
  body: { paddingHorizontal: space.page, gap: space.sm, paddingBottom: space.xxxl },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  input: { height: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  emoji: { width: 48, height: 48, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 24 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.xl },
});
