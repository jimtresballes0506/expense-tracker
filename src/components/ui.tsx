import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { budgetLevel, formatMoney, type AnyCategory, type CategoryInfo } from '../data';
import { useStore } from '../store';
import { cardShadow, radius, space, type, useColors } from '../theme';
import { Icon, type IconName } from './Icon';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg }, cardShadow, style]}>{children}</View>;
}

export function IconButton({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: c.surfaceContainer }]}
    >
      <Icon name={name} size={22} color={c.onSurface} />
    </Pressable>
  );
}

export function ProgressBar({ spent, budget, height = 8 }: { spent: number; budget: number; height?: number }) {
  const c = useColors();
  const level = budgetLevel(spent, budget);
  const fill = level === 'over' ? c.error : level === 'warning' ? c.warning : c.primary;
  const pct = budget > 0 ? Math.min(spent / budget, 1) : 1;
  return (
    <View style={{ height, borderRadius: radius.full, backgroundColor: c.surfaceContainer, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${pct * 100}%`, borderRadius: radius.full, backgroundColor: fill }} />
    </View>
  );
}

/** A category's emoji on a faded circle of its color. Pass `info` to show one that isn't saved yet. */
export function CategoryBadge({ category, info, size = 44 }: { category?: AnyCategory; info?: Pick<CategoryInfo, 'emoji' | 'color'>; size?: number }) {
  const c = useColors();
  const { categoryInfo } = useStore();
  const { emoji, color } = info ?? categoryInfo(category ?? '');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${color}${c.categoryTint}`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.45 }}>{emoji}</Text>
    </View>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[type.labelLg, { color: c.onSurfaceVariant, marginTop: space.lg, marginBottom: space.xs }]}>{children}</Text>;
}

export function Donut({ slices, size = 200 }: { slices: { value: number; color: string }[]; size?: number }) {
  const c = useColors();
  const r = 72;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((t, s) => t + s.value, 0);
  let offset = 0;
  return (
    <Svg width={size} height={size} viewBox="0 0 180 180" style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={90} cy={90} r={r} fill="none" stroke={c.surfaceContainer} strokeWidth={20} />
      {total > 0 &&
        slices.map((s, i) => {
          const len = (s.value / total) * circumference;
          const el = (
            <Circle
              key={i}
              cx={90}
              cy={90}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={20}
              strokeDasharray={`${len} ${circumference}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
    </Svg>
  );
}

export function MoneyText({ amount, symbol, whole, style }: { amount: number; symbol: string; whole?: boolean; style?: object }) {
  return <Text style={[{ fontVariant: ['tabular-nums'] }, style]}>{formatMoney(amount, symbol, whole)}</Text>;
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
