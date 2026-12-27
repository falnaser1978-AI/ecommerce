import { useColorScheme } from "react-native";
import { fonts, palette, radius, spacing, typography, type Colors } from "./tokens";

export type Theme = {
  scheme: "light" | "dark";
  colors: Colors;
  fonts: typeof fonts;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
};

/** The current theme. Follows the device's light/dark setting, like the web app. */
export function useTheme(): Theme {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return { scheme, colors: palette[scheme], fonts, spacing, radius, typography };
}
