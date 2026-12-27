import { StyleSheet, View } from "react-native";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";
import { gridSize } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

/** The faint graph-paper grid the web app draws behind every page. */
export function GridBackground() {
  const { colors } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern id="grid" width={gridSize} height={gridSize} patternUnits="userSpaceOnUse">
          <Path d={`M0 0.5 H${gridSize} M0.5 0 V${gridSize}`} stroke={colors.grid} strokeWidth={1} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#grid)" />
    </Svg>
    </View>
  );
}
