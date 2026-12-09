import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

export const SPINNER_DELAY_MS = 300;
export const SPINNER_MIN_MS = 500;

/**
 * True only once `loading` has lasted SPINNER_DELAY_MS, then stays true for at
 * least SPINNER_MIN_MS, so quick loads never flash a spinner (UI principle 13).
 */
export function useDelayedSpinner(loading: boolean): boolean {
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (loading && !visible) {
      const timer = setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, SPINNER_DELAY_MS);
      return () => clearTimeout(timer);
    }
    if (!loading && visible) {
      const left = SPINNER_MIN_MS - (Date.now() - shownAt.current);
      const timer = setTimeout(() => setVisible(false), Math.max(0, left));
      return () => clearTimeout(timer);
    }
  }, [loading, visible]);

  return visible;
}

type Props = {
  /** Pass the result of useDelayedSpinner when the screen also gates content on it. */
  visible: boolean;
  text?: string;
  color?: string;
};

/** The list-loading block: large spinner plus optional caption. Renders nothing when hidden. */
export function DelayedSpinner({ visible, text, color }: Props) {
  const colors = useColors();
  if (!visible) return null;
  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={text}>
      <ActivityIndicator size="large" color={color ?? colors.primary} />
      {text ? <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 40, alignItems: "center" },
  text: { marginTop: 8, fontSize: 13 },
});
