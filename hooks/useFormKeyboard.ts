import { useEffect, useRef } from "react";
import {
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAndroidKeyboardLift } from "@/hooks/useAndroidKeyboardLift";

const MARGIN = 16;

/**
 * Where to scroll so a field (window y and height) sits inside the visible scroll area,
 * or null when it already does. A field taller than the area keeps its top in view.
 */
export function scrollToShow(
  scrollY: number,
  fieldTop: number,
  fieldHeight: number,
  viewTop: number,
  viewHeight: number,
): number | null {
  const below = fieldTop + fieldHeight + MARGIN - (viewTop + viewHeight);
  const above = viewTop + MARGIN - fieldTop;
  if (above > 0) return Math.max(0, scrollY - above);
  if (below > 0) return scrollY + Math.min(below, fieldTop - viewTop - MARGIN);
  return null;
}

/**
 * Keeps the focused field of a scrolling form above the keyboard (RID-52).
 * Android draws edge to edge, so the window does not shrink and KeyboardAvoidingView
 * does nothing there: pad the form by the keyboard, then scroll the focused field into view.
 * Put rootRef on the SafeAreaView (bottom edge), paddingBottom on the view around the
 * ScrollView, and scrollRef and onScroll on the ScrollView.
 */
export function useFormKeyboard() {
  const insets = useSafeAreaInsets();
  const rootRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  // The SafeAreaView already pads the navigation bar.
  const paddingBottom = Math.max(0, useAndroidKeyboardLift(rootRef) - insets.bottom);

  useEffect(() => {
    if (paddingBottom <= 0) return;
    // Wait a frame so the padding is laid out before measuring.
    const frame = requestAnimationFrame(() => {
      const field = TextInput.State.currentlyFocusedInput();
      const scroll = scrollRef.current?.getNativeScrollRef();
      if (!field || !scroll) return;
      scroll.measureInWindow((_vx, viewTop, _vw, viewHeight) =>
        field.measureInWindow((_x, top, _w, height) => {
          const y = scrollToShow(scrollY.current, top, height, viewTop, viewHeight);
          if (y !== null) scrollRef.current?.scrollTo({ y, animated: true });
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [paddingBottom]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  };

  return { rootRef, scrollRef, paddingBottom, onScroll };
}
