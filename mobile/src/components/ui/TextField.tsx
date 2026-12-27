import { useState } from "react";
import { TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

type Props = TextInputProps & { label: string; error?: string; containerStyle?: ViewStyle };

/**
 * Labelled input, styled like the web's: rounded-md, zinc-300 border (zinc-700 dark), white
 * field (zinc-900 dark), text-sm; the border turns ink while focused.
 */
export function TextField({ label, error, containerStyle, style, onFocus, onBlur, ...rest }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: spacing.xs }, containerStyle]}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          typography.body,
          {
            minHeight: 44,
            borderWidth: 1,
            color: colors.foreground,
            backgroundColor: colors.field,
            borderColor: error ? colors.dangerBorder : focused ? colors.ink : colors.fieldBorder,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
