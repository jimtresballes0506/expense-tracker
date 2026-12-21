import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '../components/ui';
import { ACCOUNT_TYPE_INFO, ACCOUNT_TYPES, type AccountType } from '../data';
import { useStore } from '../store';
import { radius, space, type, useColors } from '../theme';

export default function AccountEditScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, currencySymbol, saveAccount, deleteAccount } = useStore();
  const existing = id ? accounts.find((a) => a.id === id) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [accountType, setAccountType] = useState<AccountType>(existing?.type ?? 'bank');
  const [balanceText, setBalanceText] = useState(existing ? String(existing.startingBalance) : '');

  const trimmed = name.trim();
  const duplicate = accounts.some((a) => a.id !== existing?.id && a.name.toLowerCase() === trimmed.toLowerCase());
  const balance = balanceText.trim() === '' ? 0 : Number(balanceText.replace(/,/g, ''));
  const valid = trimmed !== '' && !duplicate && Number.isFinite(balance);

  const save = () => {
    if (!valid) return;
    saveAccount({ id: existing?.id, name: trimmed, type: accountType, startingBalance: Math.round(balance * 100) / 100 });
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const result = deleteAccount(existing.id);
          if (result === 'deleted') router.back();
          else if (result === 'last') Alert.alert("Can't delete", 'You need at least one account.');
          else Alert.alert("Can't delete", 'This account has entries. Delete or move them to another account first.');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={styles.header}>
        <Text style={[type.titleLg, { color: c.onSurface }]}>{existing ? 'Edit account' : 'Add account'}</Text>
        <View style={{ flexDirection: 'row' }}>
          {existing && <IconButton name="delete" label="Delete account" onPress={remove} />}
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={[type.labelLg, { color: c.onSurfaceVariant }]}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. BDO, GCash, Wallet"
          placeholderTextColor={c.outline}
          autoFocus={!existing}
          maxLength={30}
          style={[type.bodyLg, styles.input, { color: c.onSurface, backgroundColor: c.surface, borderColor: c.outlineVariant }]}
        />
        {duplicate && <Text style={[type.bodyMd, { color: c.error }]}>You already have an account with this name.</Text>}

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Type</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {ACCOUNT_TYPES.map((t) => {
            const selected = t === accountType;
            return (
              <Pressable
                key={t}
                onPress={() => setAccountType(t)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.chip, { backgroundColor: selected ? c.primary : c.surfaceContainer }]}
              >
                <Text style={[type.labelLg, { color: selected ? c.onPrimary : c.onSurface }]}>
                  {ACCOUNT_TYPE_INFO[t].emoji} {ACCOUNT_TYPE_INFO[t].label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.md }]}>Starting balance</Text>
        <View style={[styles.input, styles.moneyInput, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
          <Text style={[type.bodyLg, { color: c.onSurfaceVariant }]}>{currencySymbol}</Text>
          <TextInput
            value={balanceText}
            onChangeText={setBalanceText}
            keyboardType="numbers-and-punctuation"
            placeholder="0.00"
            placeholderTextColor={c.outline}
            style={[type.bodyLg, { flex: 1, color: c.onSurface }]}
            accessibilityLabel="Starting balance"
          />
        </View>
        <Text style={[type.bodyMd, { color: c.onSurfaceVariant }]}>
          How much is in this account right now. Use a minus sign for a debt, like a credit card.
        </Text>

        <Pressable
          disabled={!valid}
          onPress={save}
          style={[styles.save, { backgroundColor: valid ? c.primary : c.surfaceContainer }]}
        >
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
  input: { height: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  moneyInput: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { paddingHorizontal: space.lg, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  save: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: space.xl },
});
