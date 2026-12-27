import { useWindowDimensions } from "react-native";
import { breakpoints } from "@/theme/tokens";

export type SizeClass = "phone" | "tablet" | "desktop";

/** Layout facts for the current window size. Re-renders on rotation and window resize. */
export function useResponsive() {
  const { width } = useWindowDimensions();
  const size: SizeClass =
    width >= breakpoints.desktop ? "desktop" : width >= breakpoints.tablet ? "tablet" : "phone";
  return {
    width,
    size,
    isPhone: size === "phone",
    /** Columns for card grids. */
    columns: size === "desktop" ? 3 : size === "tablet" ? 2 : 1,
    /** Widest the main content gets, so lines stay readable on big screens. */
    contentMaxWidth: size === "phone" ? width : 960,
    /** Side padding around the content. */
    gutter: size === "phone" ? 16 : 32,
  };
}
