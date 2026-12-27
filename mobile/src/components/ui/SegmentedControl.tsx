import { Pressable, View } from "react-native";
import { useTheme } from "@/theme/useTheme";
import { AppText } from "./AppText";

type Props<T extends string> = {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
};

/** Joined buttons with one chosen, like the web's kg / lb switch and view tabs. */
export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: "row", alignSelf: "flex-start", overflow: "hidden", borderWidth: 1, borderColor: colors.fieldBorder, borderRadius: radius.md }}
    >
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <Pressable
            key={opt}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt)}
            style={({ pressed }) => ({
              minHeight: 40,
              justifyContent: "center",
              paddingHorizontal: spacing.lg,
              backgroundColor: selected ? colors.ink : pressed ? colors.hover : "transparent",
            })}
          >
            <AppText tone={selected ? "onInk" : "default"}>{opt}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
