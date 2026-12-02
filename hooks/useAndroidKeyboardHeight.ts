import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/**
 * Android only: the keyboard's height above the navigation bar, 0 when hidden (and always 0 on iOS).
 * The apps draw edge to edge (SDK 54), so Android no longer resizes the window for the keyboard
 * and KeyboardAvoidingView's position maths can miss it (APP-115 c). Pad the bottom by this instead.
 * shortcut: covers screens with the input at the bottom; react-native-keyboard-controller would cover all, but needs a new build.
 */
export function useAndroidKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setHeight(Math.max(0, e.endCoordinates?.height ?? 0)),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
