import { Text, type TextProps, type TextStyle } from "react-native";
import type { TextVariant } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

export type TextTone = "default" | "muted" | "danger" | "onInk";
type Props = TextProps & { variant?: TextVariant; tone?: TextTone };

/** Text in the shared type scale and colours. Use this instead of <Text>. */
export function AppText({ variant = "body", tone = "default", style, ...rest }: Props) {
  const { colors, typography } = useTheme();
  const color = {
    default: colors.foreground,
    muted: colors.muted,
    danger: colors.dangerText,
    onInk: colors.onInk,
  }[tone];
  return <Text style={[typography[variant] as TextStyle, { color }, style]} {...rest} />;
}
