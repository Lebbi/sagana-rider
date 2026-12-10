import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  type GestureResponderHandlers,
  type LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  View,
} from "react-native";

/** Close when dragged past this share of the sheet's height (UI principles 12 and 16). */
export const SHEET_DISMISS_FRACTION = 0.25;
/** …or released downward faster than this, in px/ms (PanResponder's vy unit). */
export const SHEET_DISMISS_VELOCITY = 0.4;

export function shouldDismissSheet(dy: number, vy: number, sheetHeight: number): boolean {
  if (dy <= 0) return false;
  return dy > sheetHeight * SHEET_DISMISS_FRACTION || vy > SHEET_DISMISS_VELOCITY;
}

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => live && setReduce(value))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * Drag-to-close for a sheet. Put `onLayout` and `sheetStyle` on the sheet (an Animated.View)
 * and `panHandlers` on <SheetHandle>. `onDismiss` must be the sheet's own close path; pass
 * `canDismiss={false}` while closing isn't allowed (e.g. a request in flight).
 */
export function useSheetDrag(
  onDismiss: () => void,
  { visible = true, canDismiss = true }: { visible?: boolean; canDismiss?: boolean } = {},
) {
  const [translateY] = useState(() => new Animated.Value(0));
  const height = useRef(0);
  const reduceMotion = useReduceMotion();
  const latest = useRef({ onDismiss, canDismiss, reduceMotion });
  useLayoutEffect(() => {
    latest.current = { onDismiss, canDismiss, reduceMotion };
  });

  // A sheet that stays mounted opens again at rest.
  useEffect(() => {
    if (visible) translateY.setValue(0);
  }, [visible, translateY]);

  // Created once; the callbacks read `latest` and `height` only while a drag is running, never in render.
  // eslint-disable-next-line react-hooks/refs -- see above
  const [panHandlers] = useState(() => {
    const settle = () => {
      if (latest.current.reduceMotion) translateY.setValue(0);
      else Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 8, tension: 65 }).start();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
      onPanResponderMove: (_, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (latest.current.canDismiss && shouldDismissSheet(g.dy, g.vy, height.current)) {
          latest.current.onDismiss();
        } else {
          settle();
        }
      },
      onPanResponderTerminate: settle,
    }).panHandlers;
  });

  return {
    panHandlers,
    sheetStyle: { transform: [{ translateY }] },
    onLayout: (e: LayoutChangeEvent) => {
      height.current = e.nativeEvent.layout.height;
    },
    reduceMotion,
  };
}

/** The visible grab bar at the top of a sheet; the close button stays for screen readers. */
export function SheetHandle({ panHandlers }: { panHandlers: GestureResponderHandlers }) {
  return (
    <View style={styles.hitArea} {...panHandlers} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.bar} />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: { alignSelf: "stretch", alignItems: "center", paddingTop: 8, paddingBottom: 12 },
  bar: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#C9CFC9" },
});
