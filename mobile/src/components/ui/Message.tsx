import { View } from "react-native";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

/**
 * Inline error or notice, like the web's red alert (bg-red-50 text-red-700) and grey notice
 * (border-line bg-surface). Renders nothing without text.
 */
export function Message({ text, tone = "danger" }: { text?: string | null; tone?: "danger" | "info" }) {
  const { colors, radius, spacing } = useTheme();
  if (!text) return null;
  const danger = tone === "danger";
  return (
    <View
      accessibilityRole={danger ? "alert" : "text"}
      style={{
        backgroundColor: danger ? colors.dangerBg : colors.surface,
        borderWidth: danger ? 0 : 1,
        borderColor: colors.line,
        borderRadius: radius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
      }}
    >
      <AppText tone={danger ? "danger" : "default"}>{text}</AppText>
    </View>
  );
}
