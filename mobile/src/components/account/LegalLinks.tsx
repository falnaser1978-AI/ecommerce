import * as Linking from "expo-linking";
import { View } from "react-native";
import { Button } from "@/components/ui";

const SITE = "https://ecommerce-two-phi-25.vercel.app";

/** Privacy policy and support, on the website. Apple wants both reachable from inside the app. */
export function LegalLinks() {
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>
      <Button variant="ghost" size="sm" accessibilityRole="link" title="Privacy policy" onPress={() => Linking.openURL(`${SITE}/privacy`)} />
      <Button variant="ghost" size="sm" accessibilityRole="link" title="Support" onPress={() => Linking.openURL(`${SITE}/support`)} />
    </View>
  );
}
