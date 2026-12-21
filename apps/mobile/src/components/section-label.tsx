import { Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { useTheme } from '@/theme';

type Props = {
  children: string;
  /** Usually just padding. */
  style?: StyleProp<TextStyle>;
};

/** A small uppercase header above a group of rows, like "NEW · 1" or "ACCOUNT". */
export function SectionLabel({ children, style }: Props) {
  const { colors, typography } = useTheme();
  return (
    <Text accessibilityRole="header" style={[typography.label, { color: colors.textMuted }, style]}>
      {children}
    </Text>
  );
}
