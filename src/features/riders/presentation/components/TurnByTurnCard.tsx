/**
 * src/features/riders/presentation/components/TurnByTurnCard.tsx
 *
 * Shows the current navigation instruction + speaks it via expo-speech.
 * Triggers haptic feedback when approaching a turn.
 *
 * @see docs/maps-implementation-plan.md
 */

import { scale, verticalScale } from "@/constants/DesignSystem";
import { fontFamily } from "@/constants/FontTheme";
import { IconTheme, MaterialIcons } from "@/constants/IconTheme";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import { stepInstruction } from "@/lib/routingApi";
import { formatDistance } from "@/features/riders/presentation/utils/routeProgress";
import type { ManeuverType, RouteStep } from "@/types/maps";
import * as Haptics from "expo-haptics";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";

export interface TurnByTurnCardProps {
  /** Current step the rider is on. Null while loading. */
  currentStep: RouteStep | null;
  /** Next step after current. Null if this is the last step. */
  nextStep: RouteStep | null;
  /** Distance to next maneuver point in meters (calculated from GPS). */
  distanceToNextStep: number;
  /** Current ETA in minutes. */
  etaMinutes: number;
  /** Rider turned the voice off with the volume button. */
  muted?: boolean;
  /** Trip done, 0 to 1. Shown as a bar when given. */
  progress?: number;
  /** Metres left on the trip, shown beside the bar. */
  remainingDistance?: number;
}

// Metres before a turn at which its instruction is spoken.
const SPEAK_WITHIN = 200;

// ============================================================
// Maneuver → Icon mapping
// ============================================================

const MANEUVER_ICONS: Record<ManeuverType, string> = {
  "turn-left": "turn-left",
  "turn-right": "turn-right",
  "turn-slight-left": "turn-slight-left",
  "turn-slight-right": "turn-slight-right",
  "turn-sharp-left": "turn-sharp-left",
  "turn-sharp-right": "turn-sharp-right",
  straight: "straight",
  uturn: "u-turn-left",
  arrive: "location-on",
  depart: "navigation",
  roundabout: "roundabout-right",
  merge: "merge",
  fork: "alt-route",
};

// ============================================================
// Component
// ============================================================

export default function TurnByTurnCard({
  currentStep,
  nextStep,
  distanceToNextStep,
  etaMinutes,
  muted = false,
  progress,
  remainingDistance,
}: TurnByTurnCardProps) {
  const colors = useColors();
  const t = useT();
  const lastSpokenStepRef = useRef<string | null>(null);
  const lastHapticDistanceRef = useRef<number | null>(null);

  // ----------------------------------------------------------
  // Voice + haptic triggers
  // ----------------------------------------------------------

  const speakInstruction = useCallback((instruction: string) => {
    Speech.speak(instruction, {
      language: "en",
      rate: 0.9,
      pitch: 1.0,
    });
  }, []);

  const triggerHaptic = useCallback(async (style: "light" | "success") => {
    try {
      if (style === "success") {
        await Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
      } else {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {
      // Haptics not available on this device
    }
  }, []);

  // A step's maneuver happens where the step starts, so the turn ahead is the next step's.
  const upcoming = nextStep ?? currentStep;
  const upcomingText = upcoming ? stepInstruction(upcoming) : "";

  // Speak the turn ahead once, when it is close enough to act on.
  useEffect(() => {
    if (!upcoming || distanceToNextStep > SPEAK_WITHIN) return;

    const stepKey = `${upcoming.maneuver}-${upcoming.name}-${upcoming.startCoord.latitude}-${upcoming.startCoord.longitude}`;
    if (lastSpokenStepRef.current === stepKey) return;
    lastSpokenStepRef.current = stepKey;

    if (upcoming.maneuver === "depart" || upcoming.maneuver === "arrive" || muted) return;

    speakInstruction(upcomingText);
  }, [upcoming, upcomingText, distanceToNextStep, speakInstruction, muted]);

  useEffect(() => {
    if (muted) Speech.stop();
  }, [muted]);

  // Haptic when approaching turn (< 100m)
  useEffect(() => {
    if (!currentStep || distanceToNextStep <= 0) return;

    if (distanceToNextStep < 100 && lastHapticDistanceRef.current === null) {
      lastHapticDistanceRef.current = distanceToNextStep;
      triggerHaptic("light");
    }

    // Reset haptic ref when we move to a new step
    if (distanceToNextStep > 200) {
      lastHapticDistanceRef.current = null;
    }
  }, [distanceToNextStep, currentStep, triggerHaptic]);

  // Speak arrival + success haptic
  useEffect(() => {
    if (!currentStep || currentStep.maneuver !== "arrive") return;

    const stepKey = `arrive-${currentStep.instruction}`;
    if (lastSpokenStepRef.current === stepKey) return;
    lastSpokenStepRef.current = stepKey;

    if (!muted) speakInstruction(t("nav.arrivedSpoken"));
    triggerHaptic("success");
  }, [currentStep, speakInstruction, triggerHaptic, muted]);

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  if (!currentStep) {
    return (
      <View style={[styles.card, styles.container, { backgroundColor: colors.surface }]}>
        <MaterialIcons
          name={IconTheme.navigation}
          size={scale(28)}
          color={colors.primary}
        />
        <Text
          style={[styles.instructionText, { color: colors.textSecondary }]}
          numberOfLines={1}
        >
          {t("nav.calculating")}
        </Text>
      </View>
    );
  }

  const iconName = MANEUVER_ICONS[upcoming!.maneuver] ?? "navigation";
  const distanceText = formatDistance(distanceToNextStep);
  const percent = Math.round((progress ?? 0) * 100);

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface }]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${distanceText}, ${upcomingText}. ${etaMinutes} ${t("nav.min")}`}
    >
      <View style={styles.container}>
        <View style={[styles.iconWrap, { backgroundColor: colors.primary }]}>
          <MaterialIcons name={iconName as any} size={scale(44)} color="#FFFFFF" />
        </View>

        <View style={styles.textWrap}>
          <Text
            style={[styles.distanceText, { color: colors.text }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
          >
            {distanceText}
          </Text>
          <Text
            style={[styles.instructionText, { color: colors.text }]}
            numberOfLines={2}
            maxFontSizeMultiplier={1.3}
          >
            {upcomingText}
          </Text>
        </View>

        <View style={styles.etaWrap}>
          <Text style={[styles.etaText, { color: colors.primary }]} maxFontSizeMultiplier={1.3}>
            {etaMinutes}
          </Text>
          <Text style={[styles.etaLabel, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
            {t("nav.min")}
          </Text>
        </View>
      </View>

      {progress != null ? (
        <View style={styles.progressRow}>
          <View
            style={[styles.progressTrack, { backgroundColor: colors.primaryContainer }]}
            accessibilityRole="progressbar"
            accessibilityLabel={t("nav.tripProgress")}
            accessibilityValue={{ min: 0, max: 100, now: percent }}
          >
            <View style={[styles.progressFill, { width: `${percent}%`, backgroundColor: colors.primary }]} />
          </View>
          {remainingDistance != null ? (
            <Text
              style={[styles.remainingText, { color: colors.textSecondary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {t("nav.remaining", { distance: formatDistance(remainingDistance) })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// ============================================================
// Styles
// ============================================================

const styles = StyleSheet.create({
  card: {
    borderRadius: scale(18),
    paddingHorizontal: scale(14),
    paddingVertical: verticalScale(12),
    gap: verticalScale(10),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(12),
  },
  iconWrap: {
    width: scale(64),
    height: scale(64),
    borderRadius: scale(16),
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  distanceText: {
    fontFamily: fontFamily.bold,
    fontSize: scale(34),
    fontWeight: "800",
    lineHeight: scale(40),
  },
  instructionText: {
    fontFamily: fontFamily.semiBold,
    fontSize: scale(17),
    fontWeight: "600",
  },
  etaWrap: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: scale(48),
  },
  etaText: {
    fontFamily: fontFamily.bold,
    fontSize: scale(26),
    fontWeight: "800",
  },
  etaLabel: {
    fontFamily: fontFamily.medium,
    fontSize: scale(13),
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(10),
  },
  progressTrack: {
    flex: 1,
    height: verticalScale(10),
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  remainingText: {
    fontFamily: fontFamily.semiBold,
    fontSize: scale(14),
    fontWeight: "600",
  },
});
