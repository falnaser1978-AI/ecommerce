import { ActivityIndicator, Pressable, type PressableProps, type ViewStyle } from "react-native";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "link" | "danger";

type Props = Omit<PressableProps, "style" | "children"> & {
  title: string;
  variant?: ButtonVariant;
  size?: "md" | "sm";
  loading?: boolean;
  style?: ViewStyle;
};

/**
 * Same buttons as the web app:
 * - primary:   bg-ink text-on-ink rounded-md font-medium (dims when pressed, like hover:bg-ink/80)
 * - secondary: border border-zinc-300 rounded-md (grey fill when pressed, like hover:bg-zinc-100)
 * - danger:    red outline and text, for something that can't be undone
 * - ghost:     text-zinc-500
 * - link:      font-medium text-ink, inline (no underline, like the web until hover)
 * Heights stay at least 44pt so they are easy to tap.
 */
export function Button({ title, variant = "primary", size = "md", loading, disabled, style, ...rest }: Props) {
  const { colors, radius, spacing } = useTheme();
  const isDisabled = disabled || loading;
  const solid = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        {
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.md,
          paddingHorizontal: variant === "link" ? spacing.xs : size === "sm" ? spacing.md : spacing.lg,
          borderWidth: 1,
          borderColor: variant === "secondary" ? colors.fieldBorder : variant === "danger" ? colors.dangerBorder : solid ? colors.ink : "transparent",
          backgroundColor: solid ? colors.ink : variant === "secondary" && pressed ? colors.hover : variant === "danger" && pressed ? colors.dangerBg : "transparent",
          opacity: isDisabled ? 0.5 : solid && pressed ? 0.8 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={solid ? colors.onInk : colors.foreground} />
      ) : (
        <AppText
          variant="button"
          tone={solid ? "onInk" : variant === "ghost" ? "muted" : variant === "danger" ? "danger" : "default"}
        >
          {title}
        </AppText>
      )}
    </Pressable>
  );
}
