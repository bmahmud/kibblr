import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Bigger corners and a deeper shadow, for the one card that leads a screen (Today). */
  raised?: boolean;
};

/** A rounded surface with a soft shadow (a hairline border in dark mode). */
export function Card({ children, style, raised = false }: Props) {
  const { colors, radius, elevation } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: colors.surface, borderRadius: raised ? radius.xl : radius.lg },
        elevation(raised ? 'raised' : 'card'),
        style,
      ]}>
      {children}
    </View>
  );
}
