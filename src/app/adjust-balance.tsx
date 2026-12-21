import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '../components/ui';
import { accountBalance, formatMoney } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function AdjustBalanceScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, expenses, currencySymbol: sym, adjustBalance } = useStore();
  const account = accounts.find((a) => a.id === id);
  const current = account ? accountBalance(account, expenses) : 0;
  const [text, setText] = useState('');

  const actual = Number(text.replace(/,/g, ''));
  const entered = text.trim() !== '' && Number.isFinite(actual);
  const diff = entered ? Math.round((actual - current) * 100) / 100 : 0;
  const canSave = !!account && entered && diff !== 0;

  const save = () => {
    if (!account || !canSave) return;
    adjustBalance(account.id, actual);
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>Adjust balance</Text>
        <IconButton name="close" label="Close" onPress={() => router.back()} />
      </View>

      <View style={styles.body}>
        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
          Spendly shows <Text style={{ color: c.onSurface, fontFamily: type.labelLg.fontFamily }}>{formatMoney(current, sym)}</Text>{' '}
          in {account?.name ?? 'this account'}. Enter what your bank or wallet actually shows.
        </Text>

        <View style={[styles.input, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.headlineLg, { color: c.onSurfaceVariant }]}>{sym}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="numbers-and-punctuation"
            autoFocus
            placeholder={current.toFixed(2)}
            placeholderTextColor={c.outline}
            style={[type.headlineLg, { flex: 1, height: '100%', color: c.onSurface }]}
            accessibilityLabel="Actual balance"
          />
        </View>

        {entered && (
          <Text style={[type.bodyMd, { color: diff === 0 ? c.onSurfaceVariant : c.onSurface }]}>
            {diff === 0
              ? 'That matches. Nothing to adjust.'
              : `Adds a balance adjustment of ${diff > 0 ? '+' : ''}${formatMoney(diff, sym)} dated today. It doesn't count as spending or income.`}
          </Text>
        )}

        <Pressable disabled={!canSave} onPress={save} style={[styles.save, { backgroundColor: canSave ? c.primary : c.surfaceContainer }]}>
          <Text style={[type.titleMd, { color: canSave ? c.onPrimary : c.outline }]}>Save</Text>
        </Pressable>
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
  body: { paddingHorizontal: space.page, gap: space.md, paddingTop: space.sm },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    height: 64,
  },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
});
