import { createContext, useContext } from 'react';
import type { TextStyle } from 'react-native';

export const lightColors = {
  primary: '#0F766E',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D6F8F2',
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceContainer: '#F1F5F9',
  onSurface: '#0B1C30',
  onSurfaceVariant: '#505F76',
  outline: '#8292AA',
  outlineVariant: '#E2E8F0',
  warning: '#F59E0B',
  warningContainer: '#FFEEDE',
  onWarningContainer: '#472A00',
  error: '#DC2626',
  errorContainer: '#FFEDEA',
  onErrorContainer: '#410002',
  cat: {
    food: '#FFEEDE',
    travel: '#EAF1FF',
    shopping: '#D6F8F2',
    bills: '#FFEDEA',
    fun: '#F3E8FF',
    other: '#F1F5F9',
    salary: '#D6F8F2',
    freelance: '#EAF1FF',
    gift: '#F3E8FF',
    other_income: '#F1F5F9',
    transfer: '#F1F5F9',
    adjustment: '#F1F5F9',
  },
};

export type Colors = typeof lightColors;

export const darkColors: Colors = {
  primary: '#2DD4BF',
  onPrimary: '#00201D',
  primaryContainer: '#134E4A',
  background: '#0B1220',
  surface: '#131C2E',
  surfaceContainer: '#1E293B',
  onSurface: '#E2E8F0',
  onSurfaceVariant: '#94A3B8',
  outline: '#64748B',
  outlineVariant: '#263244',
  warning: '#FBBF24',
  warningContainer: '#3A2A10',
  onWarningContainer: '#FDE7C2',
  error: '#F87171',
  errorContainer: '#3B1414',
  onErrorContainer: '#FFDAD6',
  cat: {
    food: '#3A2A10',
    travel: '#1C2A44',
    shopping: '#134E4A',
    bills: '#3B1414',
    fun: '#2E1F47',
    other: '#1E293B',
    salary: '#134E4A',
    freelance: '#1C2A44',
    gift: '#2E1F47',
    other_income: '#1E293B',
    transfer: '#1E293B',
    adjustment: '#1E293B',
  },
};

export const ThemeContext = createContext<Colors>(lightColors);
export const useColors = () => useContext(ThemeContext);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, page: 20 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, full: 9999 };

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const type = {
  displayLg: { fontFamily: font.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  headlineLg: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.25 },
  titleLg: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.1 },
  titleMd: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  bodyLg: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyMd: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  labelLg: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  labelMd: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  labelSm: { fontFamily: font.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.2 },
} satisfies Record<string, TextStyle>;

export const cardShadow = {
  shadowColor: '#0F172A',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
};
