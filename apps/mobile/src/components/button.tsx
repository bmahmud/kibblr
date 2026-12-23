import { ActivityIndicator, Text } from 'react-native';

import { useTheme } from '@/theme';

import { PressableScale } from './pressable-scale';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'link';
  /** `danger` colors a secondary or link button's label for destructive actions, like Delete. */
  tone?: 'default' | 'danger';
  busy?: boolean;
  disabled?: boolean;
};

export function Button({ label, onPress, variant = 'primary', tone = 'default', busy = false, disabled = false }: Props) {
  const { scheme, colors, radius, spacing, typography, touchTarget, elevation } = useTheme();
  const inactive = disabled || busy;

  const background = variant === 'primary' ? colors.primary : variant === 'secondary' ? colors.surface : 'transparent';
  const textColor = variant === 'primary' ? colors.onPrimary : tone === 'danger' ? colors.statusOut : colors.primary;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={[
        {
          minHeight: touchTarget,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: background,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: colors.border,
          opacity: inactive ? 0.6 : 1,
        },
        // A filled button needs no dark-mode border, only the light-mode shadow.
        variant === 'primary' && !inactive && scheme === 'light' ? elevation('card') : null,
      ]}>
      {busy ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[typography.bodyStrong, { color: textColor }]}>{label}</Text>
      )}
    </PressableScale>
  );
}
