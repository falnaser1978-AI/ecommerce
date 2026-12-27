import { View } from "react-native";
import Svg, { G, Rect } from "react-native-svg";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

/** RepForge mark: a tilted dumbbell on an ink tile. Same art as the web's Logo.tsx and app/icon.svg. */
export function LogoMark({ size = 40 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    // Decorative: hidden from screen readers (on the wrapper, since Svg passes props to the DOM on web).
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Rect width={64} height={64} rx={8} fill={colors.ink} />
      <G transform="rotate(-30 32 32)" fill={colors.onInk}>
        <Rect x={17} y={29} width={30} height={6} rx={2} />
        <Rect x={13} y={18} width={7} height={28} rx={2.5} />
        <Rect x={44} y={18} width={7} height={28} rx={2.5} />
        <Rect x={7} y={23} width={5} height={18} rx={2} />
        <Rect x={52} y={23} width={5} height={18} rx={2} />
      </G>
    </Svg>
    </View>
  );
}

/** "Rep" in ink and "Forge" in grey, in the display font. */
export function Wordmark({ variant = "display" }: { variant?: "hero" | "display" }) {
  return (
    <AppText variant={variant} accessibilityRole="header">
      Rep<AppText variant={variant} tone="muted">Forge</AppText>
    </AppText>
  );
}

/** Mark, name and tagline in a row, like the web header. */
export function Logo() {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <LogoMark size={44} />
      <View>
        <Wordmark />
        <AppText variant="eyebrow" tone="muted">
          Forge every rep.
        </AppText>
      </View>
    </View>
  );
}
