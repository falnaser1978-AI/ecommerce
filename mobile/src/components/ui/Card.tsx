import { View, type ViewProps } from "react-native";
import { useTheme } from "@/theme/useTheme";

/** Flat grey panel, like the web's `rounded-md border border-line bg-surface p-4`. */
export function Card({ style, ...rest }: ViewProps) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
        style,
      ]}
      {...rest}
    />
  );
}
