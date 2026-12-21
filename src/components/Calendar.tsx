import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { monthTitle, parseDateKey, shiftMonth, toDateKey } from '../data';
import { radius, space, type, useColors } from '../theme';
import { Icon } from './Icon';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Month grid for picking a day. Days before `minDate` or after `maxDate` (YYYY-MM-DD) can't be picked. */
export function Calendar({
  value,
  onChange,
  minDate,
  maxDate,
}: {
  value: string;
  onChange: (date: string) => void;
  minDate?: string;
  maxDate?: string;
}) {
  const c = useColors();
  const [month, setMonth] = useState(value.slice(0, 7));
  const todayKey = toDateKey(new Date());
  const canPickToday = (!minDate || todayKey >= minDate) && (!maxDate || todayKey <= maxDate);

  const first = parseDateKey(`${month}-01`);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateKey(new Date(first.getFullYear(), first.getMonth(), i + 1))),
  ];
  while (cells.length % 7) cells.push(null);

  const navButton = (dir: -1 | 1, disabled: boolean) => (
    <Pressable
      onPress={() => setMonth((m) => shiftMonth(m, dir))}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Previous month' : 'Next month'}
      style={[styles.nav, disabled && { opacity: 0.3 }]}
    >
      <Icon name={dir < 0 ? 'chevron_left' : 'chevron_right'} size={20} color={c.onSurface} />
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        {navButton(-1, !!minDate && month <= minDate.slice(0, 7))}
        <Text style={[type.titleMd, { color: c.onSurface }]}>{monthTitle(month)}</Text>
        {navButton(1, !!maxDate && month >= maxDate.slice(0, 7))}
      </View>

      <View style={styles.grid}>
        {WEEKDAYS.map((d, i) => (
          <Text key={`w${i}`} style={[type.labelMd, styles.cell, styles.weekday, { color: c.onSurfaceVariant }]}>
            {d}
          </Text>
        ))}
        {cells.map((day, i) => {
          if (!day) return <View key={`e${i}`} style={styles.cell} />;
          const selected = day === value;
          const blocked = (!!maxDate && day > maxDate) || (!!minDate && day < minDate);
          const today = day === todayKey;
          return (
            <Pressable
              key={day}
              disabled={blocked}
              onPress={() => onChange(day)}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: blocked }}
              accessibilityLabel={day}
              style={styles.cell}
            >
              <View
                style={[
                  styles.day,
                  selected && { backgroundColor: c.primary },
                  !selected && today && { borderWidth: 1, borderColor: c.primary },
                ]}
              >
                <Text
                  style={[
                    type.bodyMd,
                    { color: selected ? c.onPrimary : blocked ? c.outline : c.onSurface },
                    (selected || today) && { fontFamily: type.labelLg.fontFamily },
                  ]}
                >
                  {Number(day.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {value !== todayKey && canPickToday ? (
        <Pressable
          onPress={() => {
            setMonth(todayKey.slice(0, 7));
            onChange(todayKey);
          }}
          hitSlop={6}
          style={styles.todayLink}
        >
          <Text style={[type.labelLg, { color: c.primary }]}>Jump to today</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, paddingBottom: space.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.xs },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  weekday: { height: 28, textAlign: 'center', textAlignVertical: 'center', lineHeight: 28 },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  todayLink: { alignSelf: 'center', paddingTop: space.sm },
});
