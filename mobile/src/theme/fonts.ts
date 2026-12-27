import { Anton_400Regular } from "@expo-google-fonts/anton";
import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from "@expo-google-fonts/geist";
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono";
import { useFonts } from "expo-font";

/** Loads the same fonts the web app uses (next/font: Geist, Geist Mono, Anton). */
export function useAppFonts() {
  const [loaded, error] = useFonts({
    Anton_400Regular,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_400Regular,
  });
  // On a font error, carry on with system fonts rather than a blank screen.
  return loaded || !!error;
}
