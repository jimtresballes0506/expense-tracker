import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';

/** Material Symbol name (Android/web) → SF Symbol name (iOS). */
const SYMBOLS = {
  settings: 'gearshape',
  add: 'plus',
  home: 'house',
  bar_chart: 'chart.bar',
  account_balance_wallet: 'wallet.bifold',
  close: 'xmark',
  calendar_today: 'calendar',
  chevron_right: 'chevron.right',
  chevron_left: 'chevron.left',
  backspace: 'delete.left',
  arrow_upward: 'arrow.up',
  arrow_downward: 'arrow.down',
  arrow_back: 'chevron.backward',
  ios_share: 'square.and.arrow.up',
  file_open: 'square.and.arrow.down',
  account_balance: 'building.columns',
  swap_horiz: 'arrow.left.arrow.right',
  delete: 'trash',
  check: 'checkmark',
  repeat: 'repeat',
  edit: 'pencil',
  search: 'magnifyingglass',
  expand_more: 'chevron.down',
  expand_less: 'chevron.up',
} as const;

export type IconName = keyof typeof SYMBOLS;

type SymbolName = ComponentProps<typeof SymbolView>['name'];

export function Icon({ name, size = 24, color, filled }: { name: IconName; size?: number; color: string; filled?: boolean }) {
  const ios = filled && name !== 'add' ? `${SYMBOLS[name]}.fill` : SYMBOLS[name];
  return (
    <SymbolView
      name={{ ios, android: name, web: name } as SymbolName}
      size={size}
      tintColor={color}
      style={{ width: size, height: size }}
    />
  );
}
