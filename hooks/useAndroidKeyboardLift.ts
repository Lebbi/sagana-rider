import { useEffect, useState, type RefObject } from "react";
import { Dimensions, Keyboard, Platform, type View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How far the keyboard covers a view whose bottom is at `viewBottom` (window coordinates).
 * The keyboard's top is worked out from its height and the navigation bar, not from
 * the event's screenY, which is what KeyboardAvoidingView trusts and gets wrong here.
 * A window Android already shrank ends above the keyboard, so this gives 0: no double lift.
 */
export function keyboardOverlap(
  viewBottom: number,
  screenHeight: number,
  keyboardHeight: number,
  navBarInset: number,
): number {
  if (keyboardHeight <= 0) return 0;
  return Math.max(0, Math.round(viewBottom - (screenHeight - keyboardHeight - navBarInset)));
}

/**
 * Android only (0 on iOS): how much bottom padding `ref`'s view needs so its content clears the keyboard.
 * The apps draw edge to edge (SDK 54), so Android may not resize the window for the
 * keyboard and the input stays under it (APP-115 c).
 * shortcut: for screens with the input at the bottom; react-native-keyboard-controller would cover all, but needs a new build.
 */
export function useAndroidKeyboardLift(ref: RefObject<View | null>): number {
  const insets = useSafeAreaInsets();
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const height = e.endCoordinates?.height ?? 0;
      const view = ref.current;
      if (!view?.measureInWindow) return;
      view.measureInWindow((_x, y, _w, h) =>
        setLift(keyboardOverlap(y + h, Dimensions.get("screen").height, height, insets.bottom)),
      );
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ref, insets.bottom]);

  return lift;
}
