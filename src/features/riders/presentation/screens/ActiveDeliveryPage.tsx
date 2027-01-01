import { IconTheme, MaterialIcons } from "@/constants/IconTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { styles } from "@/features/riders/presentation/styles/ActiveDeliveryPage.styles";
import { SaganaImage } from "@/components/ui/SaganaImage";
import { SaganaPressable } from "@/components/ui/SaganaPressable";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
    ActivityIndicator,
    Animated,
    Easing,
    GestureResponderEvent,
    Modal,
    PanResponder,
    Pressable,
    ScrollView,
    Text,
    useColorScheme,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

// New map + navigation imports
import {
  MIN_STOP_GAP,
  SHEET_DEFAULT_OFFSET,
  SHEET_EXPANDED_OFFSET,
  getSheetStops,
} from "@/features/riders/presentation/utils/sheetStops";
import { CashToCollectCard } from "@/features/riders/presentation/components/CashToCollectCard";
import InAppCallModal from "@/features/riders/presentation/components/InAppCallModal";
import MapboxAttribution from "@/features/riders/presentation/components/MapboxAttribution";
import NativeMapView from "@/features/riders/presentation/components/NativeMapView";
import TurnByTurnCard from "@/features/riders/presentation/components/TurnByTurnCard";
import { useCameraHeading } from "@/features/riders/presentation/hooks/useCameraHeading";
import { useRiderNavigation } from "@/features/riders/presentation/hooks/useRiderNavigation";
import { afterPickup, isBeforePickup } from "@/lib/deliveryStage";
import { cancelOrder, getRiderOrderById, getRiderOrders } from "@/lib/riderOrdersApi";
import type { CancelReason } from "@/lib/riderOrdersApi";
import { getOutbox, hasPendingFor, sendOrQueueStatus } from "@/lib/riderOutbox";
import { showSaganaToast } from "@/components/ui/saganaToastConfig";
import { handleApiError, handleApiSuccess } from "@/utils/errorHandler";
import { t, useT, type TextKey } from "@/lib/i18n";
import type { GeoPoint, RiderOrder } from "@/types/maps";

const removePhotoStyle = {
  position: "absolute" as const,
  top: 12,
  right: 4,
  width: 24,
  height: 24,
  borderRadius: 12,
  backgroundColor: "rgba(0,0,0,0.6)",
  alignItems: "center" as const,
  justifyContent: "center" as const,
};

function showSavedOfflineToast() {
  showSaganaToast({
    type: "info",
    text1: t("delivery.savedOfflineTitle"),
    text2: t("delivery.savedOfflineBody"),
    visibilityTime: 6000,
  });
}

const DRAG_DISMISS_THRESHOLD = 64;
const VOICE_MUTED_KEY = "sagana.voiceMuted";
const PEEK_HEIGHT_GUESS = 112;
const ACTIONS_HEIGHT_GUESS = 148;
// Mapbox credit height (about 44) plus a gap above the sheet.
const CREDIT_LIFT = 52;
// One row of 70 dp map buttons and a margin; a row keeps them above the sheet on small phones.
const MAP_CONTROLS_HEIGHT = 78;
const TOP_BAR_HEIGHT_GUESS = 104;
const SHORT_SCREEN_HEIGHT = 700;
const KEEP_AWAKE_TAG = "rider-navigation";
const BUYER_DETAILS_RETRY_MS = 10000;

const CANCEL_REASONS: { value: CancelReason; label: TextKey }[] = [
  { value: "vehicle_breakdown", label: "delivery.reasonBreakdown" },
  { value: "unreachable_contact", label: "delivery.reasonUnreachable" },
  { value: "emergency", label: "delivery.reasonEmergency" },
  { value: "other", label: "delivery.reasonOther" },
];

/**
 * Formats an OrderItem for display: "Product Name - Quantity Unit"
 * e.g., "Ampalaya - 2 kg" or "Talom (Premium) - 10 kg"
 */
function formatOrderItem(item: { productName: string; variationName?: string; quantity: number; unit: string; weightKg?: number }): string {
  const nameParts = [item.productName];
  if (item.variationName) nameParts.push(`(${item.variationName})`);
  // Use weightKg if available (more precise), otherwise quantity
  const qty = item.weightKg ?? item.quantity;
  const unit = item.unit.toLowerCase() === "kg" ? "kg" : item.unit;
  return `${nameParts.join(" ")} - ${qty} ${unit}`;
}

/**
 * Resolves farmer/seller name with fallback chain per spec:
 * shop_name -> business_name -> name -> farm_name -> 'Farmer'
 * Handles both camelCase and snake_case from API.
 * Returns 'Farmer' if pickup is undefined or no name fields present.
 */
function resolveFarmerName(pickup?: { farmerName?: string; shopName?: string; businessName?: string; name?: string; farmName?: string }): string {
  if (!pickup) return t("common.farmer");
  return (
    pickup.farmerName
    ?? pickup.shopName
    ?? pickup.businessName
    ?? pickup.name
    ?? pickup.farmName
    ?? t("common.farmer")
  );
}

/**
 * Resolves pickup address with fallback.
 * Uses full address if available, otherwise barangay + city.
 * Returns "Address pending" if pickup is undefined or no address fields present.
 */
function resolvePickupAddress(pickup?: { address?: { street?: string; barangay?: string; city?: string; province?: string }; barangay?: string; city?: string }): string {
  if (!pickup) return t("common.addressPending");
  const addr = pickup.address;
  if (addr && (addr.street || addr.barangay || addr.city || addr.province)) {
    return [addr.street, addr.barangay, addr.city, addr.province].filter(Boolean).join(", ");
  }
  // Fallback to seller-level barangay/city
  if (pickup.barangay || pickup.city) {
    return [pickup.barangay, pickup.city].filter(Boolean).join(", ");
  }
  return t("common.addressPending");
}

function MapPinNote() {
  const t = useT();
  return (
    <Text style={{ fontSize: 10.8, color: "#ba1a1a", marginTop: 4 }}>
      {t("delivery.pinMissing")}
    </Text>
  );
}

/** Phase 2 before the server has the pickup, and so before it gives the buyer's details (RID-71). */
function BuyerPendingNote() {
  const t = useT();
  return <Text style={styles.baseText}>{t("delivery.buyerPending")}</Text>;
}

/** RID-35 dialer, kept as the backup to in-app calls. */
function openDialer(phone: string) {
  const number = phone.replace(/[^\d+]/g, "");
  if (!number) {
    showSaganaToast({ type: "info", text1: t("delivery.noPhone") });
    return;
  }
  Linking.openURL(`tel:${number}`).catch(() =>
    showSaganaToast({ type: "error", text1: t("delivery.callFailed") }),
  );
}

export default function ActiveDeliveryPage() {
  const router = useRouter();
  const t = useT();
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === "dark";
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const numericOrderId = orderId ? parseInt(orderId, 10) : 0;

  const [order, setOrder] = useState<RiderOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [checkedItems, setCheckedItems] = useState<boolean[]>([]);
  const [activePhase, setActivePhase] = useState<1 | 2>(1);
  const [showPhaseTransition, setShowPhaseTransition] = useState(false);
  const [isSyncingStatus, setIsSyncingStatus] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [inAppCallOpen, setInAppCallOpen] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState<CancelReason | "">("");
  const hasCompletedPhaseOneRef = useRef(false);
  const orderRef = useRef<RiderOrder | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  // Navigation mode (RID-58): the map follows the rider, turned to where they ride.
  const [camera, setCamera] = useState<"route" | "follow" | "heading-up">("heading-up");
  const [mapHeight, setMapHeight] = useState(0);
  const [topBarHeight, setTopBarHeight] = useState(TOP_BAR_HEIGHT_GUESS);
  const [turnCardHeight, setTurnCardHeight] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(VOICE_MUTED_KEY)
      .then((v) => setVoiceMuted(v === "1"))
      .catch(() => {});
  }, []);

  const toggleVoice = useCallback(() => {
    setVoiceMuted((was) => {
      AsyncStorage.setItem(VOICE_MUTED_KEY, was ? "0" : "1").catch(() => {});
      return !was;
    });
  }, []);

  // Proof photos: base64 strings sent to backend on status update.
  // Pickup photo is required before the checklist auto-completes.
  // Delivery photos: at least one required before "Mark as Delivered"
  // is enabled; rider can add more (displayed side-by-side).
  const [pickupPhoto, setPickupPhoto] = useState<string | null>(null);
  const [deliveryPhotos, setDeliveryPhotos] = useState<string[]>([]);

  // The tab screen stays mounted between orders, so every per-order value
  // must be reset whenever the loaded order changes or finishes.
  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  // pickupSaved: the pickup is done but still waiting on this phone for signal.
  const loadOrder = useCallback((next: RiderOrder | null, pickupSaved = false) => {
    const inPhaseTwo = !!next && (pickupSaved || !isBeforePickup(next.status));
    setOrder(next);
    setCheckedItems(next ? next.pickup.items.map(() => false) : []);
    setActivePhase(inPhaseTwo ? 2 : 1);
    hasCompletedPhaseOneRef.current = inPhaseTwo;
    setPickupPhoto(null);
    setDeliveryPhotos([]);
  }, []);

  // When the Active tab is tapped without an orderId param (e.g. rider
  // taps the Active tab on the nav bar after accepting an order from Home),
  // fetch the rider's active orders from the API and load the first one.
  // Previously this just cleared state → "No Active Delivery" even when
  // the rider had an accepted/in-progress order.
  useFocusEffect(
    useCallback(() => {
      if (orderId) return; // orderId param present — useEffect handles it

      let mounted = true;
      setIsLoading(true);
      (async () => {
        try {
          // Read before the fetch, as the saved pickup may be sent in between.
          const saved = await getOutbox();
          const orders = await getRiderOrders();
          if (!mounted) return;
          const activeStatuses = [
            "accepted",
            "to_pickup",
            "arrived_pickup",
            "picked_up",
            "to_delivery",
            "arrived_delivery",
          ];
          const active = orders.find((o) => activeStatuses.includes(o.status));
          // Same order refetched on focus keeps the rider's in-progress photos.
          if (active?.orderId === orderRef.current?.orderId) {
            if (active?.status === orderRef.current?.status) return;
            // Already on the way to the buyer: only the order itself is newer.
            if (active && hasCompletedPhaseOneRef.current && !isBeforePickup(active.status)) {
              setOrder(active);
              return;
            }
          }
          loadOrder(active ?? null, saved.some((e) => e.orderId === active?.orderId));
        } catch (e) {
          if (__DEV__) console.warn("[ActiveDelivery] Failed to fetch active order:", e);
          // Network failure — keep whatever state we had rather than
          // rendering the empty state. A rider with a live delivery must
          // never see "No Active Delivery" because one fetch failed.
          // Next focus retries.
        } finally {
          if (mounted) setIsLoading(false);
        }
      })();
      return () => {
        mounted = false;
      };
    }, [orderId, loadOrder]),
  );

  // Fetch order from API — retry up to 3 times with 500ms delay because
  // the accept endpoint may not have committed the rider_id assignment
  // by the time we navigate here (race condition between acceptOrder
  // completing and ActiveDeliveryPage mounting).
  // If numericOrderId is 0 (tab switch lost the param), don't fetch —
  // the empty-state UI will show instead of an infinite spinner.
  useEffect(() => {
    if (!numericOrderId) {
      setIsLoading(false);
      return;
    }
    loadOrder(null);
    setIsLoading(true);
    let cancelled = false;
    let attempt = 0;

    const fetchWithRetry = async () => {
      while (attempt < 3) {
        attempt++;
        try {
          // Read before the fetch, as the saved pickup may be sent in between.
          const pickupSaved = await hasPendingFor(numericOrderId);
          const fetched = await getRiderOrderById(numericOrderId);
          if (cancelled) return;
          // The server also opens orders nobody has accepted (RID-60); those are not a delivery yet.
          if (fetched.status === "searching") throw new Error("Order is not assigned to this rider");
          // If the order is already delivered/cancelled, don't show it —
          // the rider already completed this delivery. Show empty state.
          if (fetched.status === "delivered" || fetched.status === "cancelled") {
            loadOrder(null);
            return;
          }
          loadOrder(fetched, pickupSaved);
          return;
        } catch (e: any) {
          if (__DEV__)
            console.warn(
              `[ActiveDelivery] Fetch attempt ${attempt} failed:`,
              e?.response?.status,
            );
          if (attempt < 3) await new Promise((r) => setTimeout(r, 500));
        }
      }
      if (!cancelled && __DEV__)
        console.warn("[ActiveDelivery] All fetch retries failed");
    };

    fetchWithRetry().finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [numericOrderId, loadOrder]);

  // RID-71: the server gives the buyer's details once it has the pickup, so the order loaded
  // before it has none. A pickup saved without signal gets there later: keep asking until then.
  const pickupDone = activePhase === 2 || showPhaseTransition;
  const buyerPending = !!order && pickupDone && isBeforePickup(order.status);
  const loadedOrderId = order?.orderId;
  useEffect(() => {
    if (!buyerPending || !loadedOrderId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        // Read before the fetch: once the saved pickup is gone, the server has answered it.
        const stillSaved = await hasPendingFor(loadedOrderId);
        const fresh = await getRiderOrderById(loadedOrderId);
        if (cancelled) return;
        const next = afterPickup(fresh.status, stillSaved);
        // Only the order changes, so the delivery photos and the phase stay.
        if (next === "show") return setOrder(fresh);
        if (next === "redo") return loadOrder(fresh);
        if (next === "close") return loadOrder(null);
      } catch {
        // No signal; the next try gets it.
      }
      if (!cancelled) timer = setTimeout(load, BUYER_DETAILS_RETRY_MS);
    };
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [buyerPending, loadedOrderId, loadOrder]);

  // Determine destination based on phase. None without a real pin, so no route is asked for.
  const target = activePhase === 1 ? order?.pickup.address : order?.delivery.address;
  const targetLat = target?.coordinatesMissing ? undefined : target?.latitude;
  const targetLng = target?.coordinatesMissing ? undefined : target?.longitude;
  const destination: GeoPoint | null = useMemo(
    () => (targetLat == null || targetLng == null ? null : { latitude: targetLat, longitude: targetLng }),
    [targetLat, targetLng],
  );

  // After pickup the farmer is no longer the destination, but riders still want their pin on the map.
  const farmerStop = useMemo(() => {
    const addr = order?.pickup.address;
    if (activePhase !== 2 || !addr || addr.coordinatesMissing) return undefined;
    return [{ point: { latitude: addr.latitude, longitude: addr.longitude }, type: "pickup" as const }];
  }, [order, activePhase]);

  // Start navigation hook
  const nav = useRiderNavigation({
    orderId: numericOrderId,
    destination,
    destinationType: activePhase === 1 ? "pickup" : "delivery",
  });
  const { cameraHeading, arrowHeading, beamDegrees } = useCameraHeading(
    !!order,
    camera === "heading-up",
    nav.riderHeading,
    nav.riderSpeed,
  );

  // Screen stays on while delivering. expo-keep-awake ships inside expo (autolinked, not in
  // package.json); required lazily like expo does, so a build without it can't crash here.
  const hasOrder = !!order;
  useEffect(() => {
    if (!hasOrder) return;
    let keepAwake: typeof import("expo-keep-awake") | null = null;
    try {
      keepAwake = require("expo-keep-awake");
      keepAwake!.activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } catch {
      return;
    }
    return () => {
      keepAwake?.deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [hasOrder]);

  // Start GPS tracking + route fetching only after the order loads
  // (destination is null until getRiderOrderById succeeds). A newer copy of
  // the same order must not restart GPS; the hook reroutes when the pin changes.
  useEffect(() => {
    if (!loadedOrderId) return;
    nav.startNavigation();
    return () => nav.stopNavigation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedOrderId]);

  const translateY = useRef(new Animated.Value(SHEET_DEFAULT_OFFSET)).current;
  const dragStartYRef = useRef(SHEET_DEFAULT_OFFSET);

  const [sheetStop, setSheetStop] = useState<"expanded" | "default" | "peek">("default");
  const isSheetLowered = sheetStop === "peek";
  const [sheetHeight, setSheetHeight] = useState(0);
  const [peekHeight, setPeekHeight] = useState(PEEK_HEIGHT_GUESS);
  const [fullHeight, setFullHeight] = useState(0);
  const [actionsHeight, setActionsHeight] = useState(ACTIONS_HEIGHT_GUESS);

  const animateSheetTo = useCallback(
    (toValue: number) =>
      Animated.timing(translateY, {
        toValue,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(),
    [translateY],
  );

  const insets = useSafeAreaInsets();
  // Stacked, the two delivery buttons would push the sheet over the map buttons here (RID-64).
  const isShortScreen = useWindowDimensions().height < SHORT_SCREEN_HEIGHT;
  // Fully open, the sheet stops under the top bar, so Call and Message stay reachable (RID-64).
  const expandedOffset = Math.max(SHEET_EXPANDED_OFFSET, insets.top + topBarHeight + 6);
  const expandedOffsetRef = useRef(expandedOffset);
  expandedOffsetRef.current = expandedOffset;
  // Lowest stop: the sheet top sits so only the handle, the checklist or cash, and the action buttons show.
  const peekOffset = Math.max(
    expandedOffset + MIN_STOP_GAP,
    sheetHeight - peekHeight - actionsHeight,
  );
  const peekOffsetRef = useRef(peekOffset);
  // On a short screen the middle stop would leave the checklist behind the action buttons: open fully instead (RID-79).
  const defaultFits = sheetHeight - fullHeight - actionsHeight >= SHEET_DEFAULT_OFFSET;
  const defaultFitsRef = useRef(defaultFits);
  useEffect(() => {
    defaultFitsRef.current = defaultFits;
  }, [defaultFits]);
  const defaultOffset = defaultFits ? SHEET_DEFAULT_OFFSET : expandedOffset;
  // A longer list scrolls instead of running behind the action buttons.
  const contentMaxHeight = sheetHeight
    ? Math.max(0, sheetHeight - actionsHeight - expandedOffset - (isSheetLowered ? MIN_STOP_GAP : 0))
    : undefined;
  const contentScrolls =
    contentMaxHeight !== undefined && (isSheetLowered ? peekHeight : fullHeight) >= Math.floor(contentMaxHeight);
  // The turn banner sits under the top bar, whatever height its text needs; no banner without a map pin.
  const turnCardTop = topBarHeight + 8;
  const hasTurnCard = !!order && !(activePhase === 1 ? order.pickup : order.delivery).address.coordinatesMissing;
  const bannerBottom = hasTurnCard ? turnCardTop + turnCardHeight : topBarHeight;
  // Map buttons sit under the turn banner; the credit stops below them.
  const controlsTop = bannerBottom + 8;
  const creditMinTop = insets.top + controlsTop + MAP_CONTROLS_HEIGHT;
  peekOffsetRef.current = peekOffset;

  const stopOffset = { expanded: expandedOffset, default: defaultOffset, peek: peekOffset }[sheetStop];
  useEffect(() => {
    if (sheetHeight > 0) animateSheetTo(stopOffset);
  }, [sheetHeight, stopOffset, animateSheetTo]);

  // A newly loaded order opens in navigation mode: sheet at peek, map full screen, heading-up.
  useEffect(() => {
    setSheetStop(loadedOrderId ? "peek" : "default");
    if (loadedOrderId) setCamera("heading-up");
  }, [loadedOrderId]);

  // While following, keep the rider's arrow in the lower part of the map that the banner and sheet leave open (RID-43).
  const sheetTop = (isSheetLowered ? peekOffset : SHEET_DEFAULT_OFFSET) - insets.top;
  const followPadding = useMemo(() => {
    if (!mapHeight || sheetTop <= bannerBottom) return undefined;
    const target = bannerBottom + 0.65 * (sheetTop - bannerBottom);
    return {
      top: Math.round(2 * target - sheetTop),
      bottom: Math.round(Math.max(0, mapHeight - sheetTop)),
    };
  }, [mapHeight, sheetTop, bannerBottom]);

  const handleMapPress = useCallback(() => {
    setSheetStop("peek");
    animateSheetTo(peekOffsetRef.current);
  }, [animateSheetTo]);

  // The map's own onPress is not delivered by every map implementation (the
  // tile fallback has none), so a short, near-stationary touch on the map
  // wrapper counts as a tap.
  const mapTouchRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const handleMapTouchStart = useCallback((e: GestureResponderEvent) => {
    const { pageX, pageY, touches } = e.nativeEvent;
    mapTouchRef.current =
      touches.length === 1 ? { x: pageX, y: pageY, t: Date.now() } : null;
  }, []);
  const handleMapTouchEnd = useCallback(
    (e: GestureResponderEvent) => {
      const start = mapTouchRef.current;
      mapTouchRef.current = null;
      if (!start) return;
      const { pageX, pageY } = e.nativeEvent;
      const moved = Math.hypot(pageX - start.x, pageY - start.y);
      if (moved < 10 && Date.now() - start.t < 400) handleMapPress();
    },
    [handleMapPress],
  );

  const allItemsChecked = useMemo(
    () => checkedItems.length > 0 && checkedItems.every(Boolean),
    [checkedItems],
  );

  // All items checked + pickup photo taken → sync pickup completion to
  // the backend (picked_up), then run the visual phase transition to
  // Phase 2. The photo is sent as proof. On sync failure the checklist
  // stays usable and the error is surfaced via toast.
  useEffect(() => {
    if (
      !allItemsChecked ||
      !pickupPhoto ||
      activePhase !== 1 ||
      hasCompletedPhaseOneRef.current
    )
      return;
    hasCompletedPhaseOneRef.current = true;

    const syncPickupComplete = async () => {
      setIsSyncingStatus(true);
      try {
        const orderId = order?.orderId ?? numericOrderId;
        const sent = await sendOrQueueStatus(orderId, "picked_up", pickupPhoto);
        if (sent === "queued") showSavedOfflineToast();
        // Rider now heads to the buyer: farmer screen flips to In Transit.
        // Best effort — pickup is already saved and "delivered" may skip this step.
        sendOrQueueStatus(orderId, "to_delivery").catch(() => {});
        setShowPhaseTransition(true);
        setTimeout(() => {
          setShowPhaseTransition(false);
          setActivePhase(2);
        }, 1200);
      } catch (e: any) {
        const status = e?.response?.status;
        const msg = e?.response?.data?.message;
        handleApiError(
          e,
          status === 422
            ? msg ?? t("delivery.collectFailed")
            : t("delivery.progressFailed"),
        );
        hasCompletedPhaseOneRef.current = false;
      } finally {
        setIsSyncingStatus(false);
      }
    };

    syncPickupComplete();
  }, [activePhase, allItemsChecked, pickupPhoto, numericOrderId, order]);

  // Surface a Sagana toast when location is off or could not be fetched,
  // so the rider is not left looking at a silent destination-only map.
  // Tapping the toast opens system settings to re-enable location.
  useEffect(() => {
    if (nav.locationStatus === "denied" || nav.locationStatus === "failed") {
      showSaganaToast({
        type: "error",
        text1:
          nav.locationStatus === "denied"
            ? t("delivery.locationOff")
            : t("delivery.locationFailed"),
        text2:
          nav.locationStatus === "denied"
            ? t("delivery.locationOffBody")
            : t("delivery.locationFailedBody"),
        actionHint: t("delivery.openSettings"),
        onPress: () => Linking.openSettings(),
      });
    }
  }, [nav.locationStatus]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Taps stay with the buttons and checkboxes; only a vertical drag takes over.
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          translateY.stopAnimation((currentValue: number) => {
            dragStartYRef.current = currentValue;
          });
        },
        onPanResponderMove: (_, gesture) => {
          const nextValue = dragStartYRef.current + gesture.dy;
          translateY.setValue(
            Math.max(
              expandedOffsetRef.current,
              Math.min(peekOffsetRef.current, nextValue),
            ),
          );
        },
        onPanResponderRelease: (_, gesture) => {
          const stops = getSheetStops(peekOffsetRef.current, expandedOffsetRef.current, defaultFitsRef.current);
          const current = dragStartYRef.current + gesture.dy;
          const nearest = stops.reduce((a, b) =>
            Math.abs(b - current) < Math.abs(a - current) ? b : a,
          );
          // A decisive flick moves one stop in its direction.
          const from = stops.reduce((a, b) =>
            Math.abs(b - dragStartYRef.current) <
            Math.abs(a - dragStartYRef.current)
              ? b
              : a,
          );
          const fromIdx = stops.indexOf(from);
          const target =
            gesture.dy > DRAG_DISMISS_THRESHOLD
              ? stops[Math.min(stops.length - 1, fromIdx + 1)]
              : gesture.dy < -DRAG_DISMISS_THRESHOLD
                ? stops[Math.max(0, fromIdx - 1)]
                : nearest;

          setSheetStop(
            target === peekOffsetRef.current ? "peek" : target === SHEET_DEFAULT_OFFSET ? "default" : "expanded",
          );
          animateSheetTo(target);
        },
      }),
    [translateY, animateSheetTo],
  );

  const handleToggleItem = (itemIndex: number) => {
    if (activePhase !== 1) return;
    setCheckedItems((previous) =>
      previous.map((itemValue, index) =>
        index === itemIndex ? !itemValue : itemValue,
      ),
    );
  };

  // Launch camera and return base64 (or null if cancelled/failed).
  const takePhoto = useCallback(async (): Promise<string | null> => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      handleApiError(
        new Error("Camera permission denied"),
        t("delivery.cameraNeeded"),
      );
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.5,
      base64: true,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return null;
    return result.assets[0].base64;
  }, []);

  const handleTakePickupPhoto = useCallback(async () => {
    const photo = await takePhoto();
    if (photo) setPickupPhoto(photo);
  }, [takePhoto]);

  const handleTakeDeliveryPhoto = useCallback(async () => {
    const photo = await takePhoto();
    if (photo) setDeliveryPhotos((prev) => [...prev, photo]);
  }, [takePhoto]);

  // Mark the order delivered — requires at least one delivery proof photo.
  // The backend allows milestone skips and credits the rider wallet
  // exactly once (idempotency-guarded). The first photo is sent as proof.
  const handleMarkDelivered = useCallback(async () => {
    if (deliveryPhotos.length === 0) return;
    const id = order?.orderId ?? numericOrderId;
    if (!id) return;
    setIsSyncingStatus(true);
    try {
      const sent = await sendOrQueueStatus(id, "delivered", deliveryPhotos[0]);
      if (sent === "queued") {
        showSavedOfflineToast();
      } else {
        handleApiSuccess(
          t("delivery.completeTitle"),
          t("delivery.completeBody"),
        );
      }
      loadOrder(null);
      router.replace({ pathname: "/tabs", params: { delivered: "1" } } as never);
    } catch (e: any) {
      const status = e?.response?.status;
      const msg = e?.response?.data?.message;
      handleApiError(
        e,
        status === 422
          ? msg ?? t("delivery.completeFailed")
          : t("delivery.saveFailed"),
      );
    } finally {
      setIsSyncingStatus(false);
    }
  }, [numericOrderId, router, deliveryPhotos, order, loadOrder]);

  // Cancel delivery — calls backend to cancel/unassign, resets rider to available
  const handleCancelDelivery = useCallback(async () => {
    if (!selectedCancelReason || !order) return;
    const id = order.orderId;
    setIsSyncingStatus(true);
    try {
      await cancelOrder(id, selectedCancelReason as CancelReason);
      handleApiSuccess(
        t("delivery.cancelledTitle"),
        t("delivery.cancelledBody"),
      );
      setShowCancelModal(false);
      setSelectedCancelReason("");
      loadOrder(null);
      router.replace("/tabs" as never);
    } catch (e: any) {
      const status = e?.response?.status;
      const msg = e?.response?.data?.message;
      handleApiError(
        e,
        status === 422
          ? msg ?? t("delivery.cancelFailed")
          : t("delivery.cancelNetworkFailed"),
      );
    } finally {
      setIsSyncingStatus(false);
    }
  }, [order, router, selectedCancelReason, loadOrder]);

  // Loading state — show spinner only while fetching
  if (isLoading) {
    return (
      <View style={styles.screen}>
        <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="large" color="#087434" />
            <Text style={{ marginTop: 12, fontSize: 14.4, color: "#7A7A7A" }}>
              {t("orderDetails.loading")}
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // Empty state — no active order (either no orderId param from tab
  // switch, or the order was already delivered/cancelled)
  if (!order) {
    return (
      <View style={styles.screen}>
        <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
            <MaterialIcons name="check-circle-outline" size={64} color="#087434" />
            <Text style={{ marginTop: 16, fontSize: 19.2, fontWeight: "600", color: "#1B1B1B", textAlign: "center" }}>
              {t("delivery.noActiveTitle")}
            </Text>
            <Text style={{ marginTop: 8, fontSize: 14.4, color: "#7A7A7A", textAlign: "center" }}>
              {t("delivery.noActiveBody")}
            </Text>
            <SaganaPressable
              style={styles.findOrderButton}
              onPress={() => router.replace("/tabs" as never)}
              accessibilityRole="button"
            >
              <Text style={styles.findOrderButtonText}>{t("delivery.findOrder")}</Text>
            </SaganaPressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // These run AFTER early returns — order is guaranteed non-null here
  const isPhaseOne = activePhase === 1;
  const mapPinMissing = (isPhaseOne ? order.pickup.address : order.delivery.address)
    .coordinatesMissing;
  const headerName = isPhaseOne
    ? resolveFarmerName(order.pickup)
    : (order.delivery.buyerName ?? t("common.buyer"));
  const headerNumber = isPhaseOne
    ? (order.pickup.farmerPhone ?? "")
    : (order.delivery.buyerPhone ?? "");
  const headerAvatar = isPhaseOne
    ? (order.pickup.farmerPhoto ?? undefined)
    : (order.delivery.buyerPhoto ?? undefined);

  const itemsChecklist = (
    <>
              <Text style={styles.sectionLabel}>{t("delivery.itemsToCollect")}</Text>
              <View style={styles.checkboxGroup}>
                {(order?.pickup.items ?? []).map((item, index) => {
                  const itemLabel = formatOrderItem(item);
                  return (
                    <Pressable
                      key={index}
                      style={styles.checkboxRow}
                      onPress={() => handleToggleItem(index)}
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: checkedItems[index],
                        disabled: activePhase !== 1,
                      }}
                      accessibilityLabel={t("delivery.markItem", { item: itemLabel })}
                    >
                      <MaterialIcons
                        name={
                          checkedItems[index]
                            ? "check-box"
                            : "check-box-outline-blank"
                        }
                        size={14}
                        color={checkedItems[index] ? "#087434" : "#C4C4C4"}
                      />
                      <Text style={styles.baseText}>{itemLabel}</Text>
                    </Pressable>
                  );
                })}
              </View>
    </>
  );
  const pickupPhotoButton = (
              <Pressable
                style={[
                  styles.captureButton,
                  styles.captureButtonCompact,
                  pickupPhoto ? { opacity: 0.5 } : null,
                ]}
                onPress={handleTakePickupPhoto}
                accessibilityRole="button"
                accessibilityLabel={t("delivery.producePhotoA11y")}
              >
                <MaterialIcons
                  name={pickupPhoto ? IconTheme.checkCircle : IconTheme.camera}
                  size={20}
                  color="#087434"
                />
                <Text style={styles.captureButtonText}>
                  {pickupPhoto ? t("delivery.producePhotoTaken") : t("delivery.takeProducePhoto")}
                </Text>
              </Pressable>
  );
  const deliveryPhotoButton = (
              <Pressable
                style={[
                  styles.captureButton,
                  styles.captureButtonCompact,
                  deliveryPhotos.length > 0 ? { opacity: 0.5 } : null,
                ]}
                onPress={handleTakeDeliveryPhoto}
                accessibilityRole="button"
                accessibilityLabel={t("delivery.deliveryPhotoA11y")}
              >
                <MaterialIcons
                  name={
                    deliveryPhotos.length > 0
                      ? IconTheme.checkCircle
                      : IconTheme.camera
                  }
                  size={20}
                  color="#087434"
                />
                <Text style={styles.captureButtonText}>
                  {deliveryPhotos.length > 0
                    ? t("delivery.deliveryPhotoTaken")
                    : t("delivery.takeDeliveryPhoto")}
                </Text>
              </Pressable>
  );
  const markDeliveredButton = (
              <Pressable
                style={[
                  styles.captureButton,
                  styles.captureButtonCompact,
                  deliveryPhotos.length === 0
                    ? { opacity: 0.4, backgroundColor: "#DCDCDC" }
                    : { backgroundColor: "#087434" },
                ]}
                onPress={handleMarkDelivered}
                disabled={isSyncingStatus || deliveryPhotos.length === 0}
                accessibilityRole="button"
                accessibilityLabel={t("delivery.markDeliveredA11y")}
              >
                {isSyncingStatus ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons
                      name={IconTheme.checkCircle}
                      size={20}
                      color={deliveryPhotos.length > 0 ? "#FFFFFF" : "#7A7A7A"}
                    />
                    <Text
                      style={[
                        styles.captureButtonText,
                        {
                          color: deliveryPhotos.length > 0 ? "#FFFFFF" : "#7A7A7A",
                        },
                      ]}
                    >
                      {t("delivery.markDelivered")}
                    </Text>
                  </>
                )}
              </Pressable>
  );

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
        <View style={[styles.statusBarStrip, { height: insets.top }]} />
        <View style={styles.mapArea} onLayout={(e) => setMapHeight(e.nativeEvent.layout.height)}>
          {/* LIVE MAP — replaces static PNG */}
          <View
            style={{ flex: 1 }}
            onTouchStart={handleMapTouchStart}
            onTouchEnd={handleMapTouchEnd}
          >
          <NativeMapView
            route={mapPinMissing ? null : nav.route}
            riderLocation={nav.riderLocation}
            riderHeading={nav.riderHeading}
            destination={destination}
            destinationType={activePhase === 1 ? "pickup" : "delivery"}
            extraStops={farmerStop}
            isDarkMode={isDarkMode}
            followRider={camera !== "route"}
            heading={cameraHeading}
            onUserPan={() => setCamera("route")}
            riderArrow={{ heading: arrowHeading, beamDegrees }}
            followPadding={followPadding}
          />
          </View>

          {/* No route, ETA or directions to a placeholder point. */}
          {!mapPinMissing ? (
            <View
              style={[styles.turnByTurnOverlay, { top: turnCardTop }]}
              onLayout={(e) => setTurnCardHeight(Math.round(e.nativeEvent.layout.height))}
            >
              <TurnByTurnCard
                currentStep={nav.currentStep}
                nextStep={nav.nextStep}
                distanceToNextStep={nav.distanceToNextStep}
                etaMinutes={nav.etaMinutes}
                muted={voiceMuted}
                progress={nav.route && nav.riderLocation ? nav.tripProgress : undefined}
                remainingDistance={nav.remainingDistance}
              />
            </View>
          ) : null}

          {/* Who and which order, then the contact buttons: one row left the name no width (RID-64). */}
          <View
            style={styles.topBar}
            onLayout={(e) => setTopBarHeight(Math.round(e.nativeEvent.layout.height))}
          >
            <View style={styles.topBarRow}>
              <Pressable
                style={styles.headerActionButton}
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel={t("delivery.goHome")}
              >
                <MaterialIcons name="arrow-back" size={21} color="#087434" />
              </Pressable>
              <SaganaImage
                source={{ uri: headerAvatar }}
                style={styles.avatar}
                contentFit="cover"
              />
              <View style={styles.topBarTextWrap}>
                <Text style={styles.topBarName} numberOfLines={1}>{headerName}</Text>
                <Text style={styles.topBarNumber} numberOfLines={1} adjustsFontSizeToFit>
                  {t("common.orderNumber", { number: order.orderNumber })}
                </Text>
              </View>
            </View>
            <View style={styles.topBarRow}>
              <Text style={[styles.topBarNumber, styles.topBarPhone]} numberOfLines={1} adjustsFontSizeToFit>
                {headerNumber}
              </Text>
              <View style={styles.topBarActions}>
                {isPhaseOne && (
                  <Pressable
                    style={styles.headerActionButton}
                    onPress={() => setShowCancelModal(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t("delivery.cancelA11y")}
                  >
                    <MaterialIcons
                      name={IconTheme.closeCircle}
                      size={21}
                      color="#BA1A1A"
                    />
                  </Pressable>
                )}
                <Pressable
                  style={[styles.headerActionButton, { backgroundColor: "#087434" }]}
                  onPress={() => setInAppCallOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t("delivery.callInAppA11y", { name: headerName })}
                >
                  <MaterialIcons name={IconTheme.phoneInTalk as any} size={21} color="#FFFFFF" />
                </Pressable>
                {inAppCallOpen && (
                  <InAppCallModal
                    orderId={order.orderId}
                    callee={isPhaseOne ? "farmer" : "buyer"}
                    name={headerName}
                    avatar={headerAvatar}
                    onUseDialer={() => {
                      setInAppCallOpen(false);
                      openDialer(headerNumber);
                    }}
                    onClose={() => setInAppCallOpen(false)}
                  />
                )}
                <Pressable
                  style={styles.headerActionButton}
                  onPress={() => openDialer(headerNumber)}
                  accessibilityRole="button"
                  accessibilityLabel={t("delivery.callA11y", { name: headerName })}
                >
                  <MaterialIcons
                    name={IconTheme.phone}
                    size={21}
                    color="#087434"
                  />
                </Pressable>
                <Pressable
                  style={styles.headerActionButton}
                  onPress={() =>
                    router.push({
                      pathname: "/tabs/DeliveryChatPage",
                      params: { orderId: String(order.orderId), with: isPhaseOne ? "farmer" : "buyer" },
                    } as never)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={t("delivery.messageA11y", { name: headerName })}
                >
                  <MaterialIcons
                    name={IconTheme.message}
                    size={20}
                    color="#087434"
                  />
                </Pressable>
              </View>
            </View>
          </View>

          <View style={[styles.mapRightControls, { top: controlsTop }]}>
            <Pressable
              style={styles.mapControlButton}
              onPress={toggleVoice}
              accessibilityRole="button"
              accessibilityLabel={t(voiceMuted ? "delivery.unmuteVoice" : "delivery.muteVoice")}
            >
              <MaterialIcons
                name={(voiceMuted ? IconTheme.volumeOff : IconTheme.volumeUp) as any}
                size={28}
                color="#FFFFFF"
              />
            </Pressable>
            <Pressable
              style={styles.mapControlButton}
              onPress={() => {
                if (camera === "heading-up") {
                  setCamera("follow");
                  return;
                }
                setCamera("heading-up");
                if (nav.isOffRoute) nav.reroute();
              }}
              accessibilityRole="button"
              accessibilityLabel={t(camera === "heading-up" ? "delivery.northUp" : "delivery.recenter")}
            >
              <MaterialIcons
                name={IconTheme.compass}
                size={25}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </View>

        {/* Mapbox credit on the sheet's top edge; stops below the right-hand map buttons. */}
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.mapCredit,
            {
              transform: [
                {
                  translateY: translateY.interpolate({
                    inputRange: [creditMinTop + CREDIT_LIFT, creditMinTop + CREDIT_LIFT + 1],
                    outputRange: [creditMinTop, creditMinTop + 1],
                    extrapolateLeft: "clamp",
                  }),
                },
              ],
            },
          ]}
        >
          <MapboxAttribution />
        </Animated.View>

        <Animated.View
          style={[
            styles.bottomSheet,
            {
              transform: [{ translateY }],
            },
          ]}
          onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
          // A list that scrolls keeps its own drags; the handle and the action buttons still move the sheet.
          {...(contentScrolls ? null : panResponder.panHandlers)}
        >
          <View
            // A new view per layout, so each one reports its height even when the two are equal.
            key={isSheetLowered ? "peek" : "full"}
            testID="sheet-content"
            style={{ maxHeight: contentMaxHeight }}
            onLayout={(e) => (isSheetLowered ? setPeekHeight : setFullHeight)(e.nativeEvent.layout.height)}
          >
          <View style={styles.sheetHandleArea} {...panResponder.panHandlers}>
            <View style={styles.sheetHandle} />
          </View>

          <ScrollView scrollEnabled={contentScrolls} persistentScrollbar>
          {isSheetLowered ? (
            <View style={styles.sheetBody}>
              {isPhaseOne ? (
                itemsChecklist
              ) : (
                <>
                  {buyerPending && <BuyerPendingNote />}
                  <CashToCollectCard order={order} />
                </>
              )}
            </View>
          ) : (
          <>
          <View style={styles.phasePillRow}>
            <View
              style={[
                styles.phasePill,
                isPhaseOne ? styles.phasePillActive : styles.phasePillInactive,
              ]}
            >
              <Text
                style={[
                  styles.phasePillText,
                  isPhaseOne ? styles.phasePillTextActive : null,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {t("delivery.phaseOne")}
              </Text>
            </View>
            <View
              style={[
                styles.phasePill,
                !isPhaseOne ? styles.phasePillActive : styles.phasePillInactive,
              ]}
            >
              <Text
                style={[
                  styles.phasePillText,
                  !isPhaseOne ? styles.phasePillTextActive : null,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {t("delivery.phaseTwo")}
              </Text>
            </View>
          </View>

          {isPhaseOne ? (
            <View style={styles.sheetBody}>
              <View style={styles.badgeWrap}>
                <Text style={styles.badgeText}>{t("delivery.currentPickup")}</Text>
              </View>
              <Text style={styles.mainTargetName}>
                {resolveFarmerName(order.pickup)}
              </Text>
              <View style={styles.locationRow}>
                <MaterialIcons
                  name={IconTheme.mapMarkerOutline}
                  size={10}
                  color="#1E1E1E"
                />
                <Text style={styles.baseText}>
                  {isPhaseOne
                    ? resolvePickupAddress(order.pickup)
                    : [
                        order.delivery.address.street,
                        order.delivery.address.barangay,
                        order.delivery.address.city,
                        order.delivery.address.province,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                </Text>
              </View>

              {mapPinMissing && <MapPinNote />}

              {itemsChecklist}

              {pickupPhoto && (
                <View>
                  <SaganaImage
                    source={{ uri: `data:image/jpeg;base64,${pickupPhoto}` }}
                    style={{
                      width: "100%",
                      height: 120,
                      borderRadius: 8,
                      marginTop: 8,
                    }}
                    contentFit="cover"
                  />
                  <Pressable
                    style={removePhotoStyle}
                    hitSlop={10}
                    onPress={() => setPickupPhoto(null)}
                    accessibilityRole="button"
                    accessibilityLabel={t("delivery.removePickupPhoto")}
                  >
                    <MaterialIcons name="close" size={14} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}

              {!pickupPhoto && allItemsChecked && (
                <Text
                  style={{
                    fontSize: 10.8,
                    color: "#ba1a1a",
                    marginTop: 8,
                    textAlign: "center",
                  }}
                >
                  {t("delivery.producePhotoHint")}
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.sheetBody}>
              <CashToCollectCard order={order} />
              <View style={[styles.badgeWrap, { marginTop: 10 }]}>
                <Text style={styles.badgeText}>{t("delivery.currentDelivery")}</Text>
              </View>
              <Text style={styles.mainTargetName}>
                {order.delivery.buyerName ?? t("common.buyer")}
              </Text>
              <View style={styles.locationRow}>
                <MaterialIcons
                  name={IconTheme.mapMarkerOutline}
                  size={10}
                  color="#1E1E1E"
                />
                <Text style={styles.baseText}>
                  {[
                    order.delivery.address.street,
                    order.delivery.address.barangay,
                    order.delivery.address.city,
                    order.delivery.address.province,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
              </View>

              {buyerPending ? <BuyerPendingNote /> : mapPinMissing && <MapPinNote />}

              {order.delivery.noteToRider ? (
                <Text style={styles.baseText}>
                  {order.delivery.noteToRider}
                </Text>
              ) : null}

              {deliveryPhotos.length > 0 && (
                <>
                  {/* Thumbnails in one row, side by side */}
                  <View
                    style={{
                      flexDirection: "row",
                      gap: 6,
                      marginTop: 8,
                    }}
                  >
                    {deliveryPhotos.map((photo, index) => (
                      <View key={index} style={{ flex: 1 }}>
                        <SaganaImage
                          source={{ uri: `data:image/jpeg;base64,${photo}` }}
                          style={{ height: 90, borderRadius: 8 }}
                          contentFit="cover"
                        />
                        <Pressable
                          style={removePhotoStyle}
                          hitSlop={10}
                          onPress={() =>
                            setDeliveryPhotos((prev) =>
                              prev.filter((_, i) => i !== index),
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={t("delivery.removeDeliveryPhoto")}
                        >
                          <MaterialIcons name="close" size={14} color="#FFFFFF" />
                        </Pressable>
                      </View>
                    ))}
                  </View>

                  {/* Add another photo — compact secondary button */}
                  <Pressable
                    style={{
                      marginTop: 8,
                      minHeight: 36,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: "#087434",
                      alignItems: "center",
                      justifyContent: "center",
                      flexDirection: "row",
                      gap: 6,
                    }}
                    onPress={handleTakeDeliveryPhoto}
                    accessibilityRole="button"
                    accessibilityLabel={t("delivery.addPhotoA11y")}
                  >
                    <MaterialIcons name="add-a-photo" size={16} color="#087434" />
                    <Text
                      style={{
                        fontFamily: "StackSansHeadline_700Bold",
                        fontSize: 9.6,
                        color: "#087434",
                        letterSpacing: 0.5,
                      }}
                    >
                      {t("delivery.addPhoto")}
                    </Text>
                  </Pressable>
                </>
              )}

              {!deliveryPhotos.length && (
                <Text
                  style={{
                    fontSize: 10.8,
                    color: "#ba1a1a",
                    marginTop: 8,
                    textAlign: "center",
                  }}
                >
                  {t("delivery.deliveryPhotoHint")}
                </Text>
              )}
            </View>
          )}
          </>
          )}
          </ScrollView>
          </View>
        </Animated.View>

        {/* The next step stays above the phone's bar wherever the sheet is (RID-79). */}
        <View
          testID="sheet-actions"
          style={[styles.sheetActions, { paddingBottom: 16 + insets.bottom }]}
          onLayout={(e) => setActionsHeight(e.nativeEvent.layout.height)}
          {...panResponder.panHandlers}
        >
          {isPhaseOne ? (
            pickupPhotoButton
          ) : isShortScreen ? (
            <View style={styles.peekButtonRow}>
              <View style={styles.peekButton}>{deliveryPhotoButton}</View>
              <View style={styles.peekButton}>{markDeliveredButton}</View>
            </View>
          ) : (
            <>
              {deliveryPhotoButton}
              {markDeliveredButton}
            </>
          )}
        </View>
      </SafeAreaView>

      <Modal
        visible={showPhaseTransition}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.phaseTransitionOverlay}>
          <View style={styles.phaseTransitionCard}>
            <ActivityIndicator size="small" color="#087434" />
            <Text style={styles.phaseTransitionText}>{t("delivery.phaseOneDone")}</Text>
          </View>
        </View>
      </Modal>

      {/* Syncing overlay — shown during picked_up / delivered PATCH */}
      <Modal
        visible={isSyncingStatus && !showPhaseTransition}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.phaseTransitionOverlay}>
          <View style={styles.phaseTransitionCard}>
            <ActivityIndicator size="small" color="#087434" />
            <Text style={styles.phaseTransitionText}>
              {activePhase === 1 ? t("delivery.completingPickup") : t("delivery.completingDelivery")}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Cancel Delivery Confirmation Modal */}
      <Modal
        visible={showCancelModal && isPhaseOne}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.cancelModalOverlay}>
          <View style={styles.cancelModalCard}>
            <Text style={styles.cancelModalTitle}>{t("delivery.cancelTitle")}</Text>
            <Text style={styles.cancelModalSubtitle}>
              {t("delivery.cancelPrompt")}
            </Text>
            <View style={styles.cancelReasonList}>
              {CANCEL_REASONS.map((reason) => (
                <Pressable
                  key={reason.value}
                  style={[
                    styles.cancelReasonItem,
                    selectedCancelReason === reason.value
                      ? styles.cancelReasonItemSelected
                      : null,
                  ]}
                  onPress={() => setSelectedCancelReason(reason.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedCancelReason === reason.value }}
                >
                  <View
                    style={[
                      styles.cancelReasonRadio,
                      selectedCancelReason === reason.value
                        ? styles.cancelReasonRadioSelected
                        : null,
                    ]}
                  />
                  <Text style={styles.cancelReasonLabel}>{t(reason.label)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.cancelModalButtons}>
              <Pressable
                style={styles.cancelModalButtonSecondary}
                onPress={() => {
                  setShowCancelModal(false);
                  setSelectedCancelReason("");
                }}
                disabled={isSyncingStatus}
              >
                <Text style={styles.cancelModalButtonTextSecondary}>{t("common.back")}</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.cancelModalButtonPrimary,
                  !selectedCancelReason || isSyncingStatus
                    ? styles.cancelModalButtonDisabled
                    : null,
                ]}
                onPress={handleCancelDelivery}
                disabled={!selectedCancelReason || isSyncingStatus}
              >
                {isSyncingStatus ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.cancelModalButtonTextPrimary}>
                    {t("delivery.confirmCancel")}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
