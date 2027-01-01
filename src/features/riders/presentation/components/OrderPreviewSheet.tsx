import { MaterialIcons } from "@/constants/IconTheme";
import { fontFamily } from "@/constants/FontTheme";
import MapboxAttribution from "@/features/riders/presentation/components/MapboxAttribution";
import NativeMapView from "@/features/riders/presentation/components/NativeMapView";
import { getPreviewRoute, roughKm } from "@/features/riders/presentation/utils/orderPreview";
import { t, useT } from "@/lib/i18n";
import { getDirections } from "@/lib/routingApi";
import type { GeoPoint, OrderItem, PreciseAddress, RiderOrder, RouteResponse } from "@/types/maps";
import { useEffect, useMemo, useState } from "react";
import {
  Animated,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SheetHandle, useSheetDrag } from "@/components/ui/SheetHandle";

const GREEN = "#087434";
const PICKUP = "#396B5C";
const DELIVERY = "#E53935";
const INK = "#141414";
const MUTED = "#6B6B6B";
// Above the Leaflet tile credit line that phones without Google services show bottom right.
const CREDIT_BOTTOM = 24;
const CREDIT_HEIGHT_GUESS = 44;
// The close button ends at 60 dp and the rider marker is 22 dp to each side of its point.
const CLOSE_BUTTON_ROOM = 84;

function addressLine(a: PreciseAddress): string {
  const text = [a.street, a.barangay, a.city].filter(Boolean).join(", ") || t("common.addressPending");
  return a.coordinatesMissing ? t("preview.pinNotSet", { address: text }) : text;
}

/** The buyer's area only: this sheet is always for an order nobody has accepted (RID-67). */
function areaLine(a: PreciseAddress): string {
  return [a.barangay, a.city].filter(Boolean).join(", ") || t("common.addressPending");
}

function itemLine(i: OrderItem): string {
  const name = i.variationName ? `${i.productName} (${i.variationName})` : i.productName;
  return `${name}  ${i.weightKg ?? i.quantity} ${i.unit}`;
}

function StopRow({
  color,
  title,
  address,
  distance,
  last,
}: {
  color: string;
  title: string;
  address: string;
  distance?: string;
  last?: boolean;
}) {
  return (
    <View style={styles.stopRow}>
      <View style={styles.spine}>
        <View style={[styles.stopDot, { backgroundColor: color }]} />
        {!last && <View style={styles.spineLine} />}
      </View>
      <View style={styles.stopText}>
        <Text style={styles.stopTitle}>{title}</Text>
        <Text style={styles.stopAddress}>{address}</Text>
      </View>
      {distance ? <Text style={styles.stopDistance}>{distance}</Text> : null}
    </View>
  );
}

export default function OrderPreviewSheet({
  order,
  riderLocation,
  accepting,
  onAccept,
  onClose,
}: {
  order: RiderOrder;
  riderLocation: GeoPoint | null;
  accepting: boolean;
  onAccept: (orderId: number) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const isDarkMode = useColorScheme() === "dark";
  const { pickup, request } = useMemo(
    () => getPreviewRoute(order, riderLocation),
    [order, riderLocation],
  );

  // Round the key so GPS jitter does not refetch the route on every fix.
  const routeKey = request
    ? [request.origin, request.destination]
        .map((p) => `${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`)
        .join(">")
    : null;
  const [route, setRoute] = useState<RouteResponse | null>(null);
  const [routeState, setRouteState] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    if (!request) {
      setRoute(null);
      setRouteState("unavailable");
      return;
    }
    let cancelled = false;
    setRouteState("loading");
    getDirections(request)
      .then((result) => {
        if (cancelled) return;
        setRoute(result);
        setRouteState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setRoute(null);
        setRouteState("unavailable");
      });
    return () => {
      cancelled = true;
    };
    // routeKey stands in for request, which is rebuilt on every GPS fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  // The credit's links grow with the text size.
  const [creditHeight, setCreditHeight] = useState(CREDIT_HEIGHT_GUESS);

  const sheetDrag = useSheetDrag(onClose, { canDismiss: !accepting });
  // Keep animationType fixed: a change rebuilds Android's dialog and the map stops drawing (RID-77).
  // Android's "Remove animations" setting already stops the slide.
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.screen}>
        <View style={styles.map}>
          <NativeMapView
            route={route}
            riderLocation={riderLocation}
            riderHeading={null}
            destination={pickup}
            destinationType="area"
            isDarkMode={isDarkMode}
            coveredBottom={CREDIT_BOTTOM + creditHeight + 6}
            sideRoom={CLOSE_BUTTON_ROOM}
          />
          <View style={styles.mapCredit} onLayout={(e) => setCreditHeight(Math.round(e.nativeEvent.layout.height))}>
            <MapboxAttribution />
          </View>
          {routeState === "unavailable" && (
            <View style={[styles.mapNote, { top: insets.top + 64 }]}>
              <Text style={styles.mapNoteText}>
                {pickup ? t("preview.routeUnavailable") : t("preview.noPin")}
              </Text>
            </View>
          )}
          <Pressable
            style={[styles.closeButton, { top: insets.top + 12 }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("preview.close")}
          >
            <MaterialIcons name="close" size={24} color={INK} />
          </Pressable>
        </View>

        <Animated.View onLayout={sheetDrag.onLayout} style={[styles.panel, { paddingBottom: 16 + insets.bottom }, sheetDrag.sheetStyle]}>
          <SheetHandle panHandlers={sheetDrag.panHandlers} />
          <ScrollView>
            <Text style={styles.stopAddress}>{t("common.orderNumber", { number: order.orderNumber })}</Text>
            <View style={styles.panelHeader}>
              <Text style={styles.fare}>{`₱${order.shippingFee.toFixed(2)}`}</Text>
              {routeState === "loading" ? (
                <ActivityIndicator size="small" color={GREEN} />
              ) : null}
            </View>

            <StopRow
              color={PICKUP}
              title={order.pickup.farmerName}
              address={addressLine(order.pickup.address)}
              distance={
                route
                  ? t("preview.aboutDistance", {
                      distance: roughKm(route.totalDistance),
                      minutes: Math.max(1, Math.round(route.totalDuration / 60)),
                    })
                  : undefined
              }
            />
            <StopRow
              color={DELIVERY}
              title={order.delivery.buyerName}
              address={areaLine(order.delivery.address)}
              last
            />
            {pickup && <Text style={styles.afterAccept}>{t("preview.farmArea")}</Text>}
            <Text style={styles.afterAccept}>{t("orderDetails.afterAccept")}</Text>

            <Text style={styles.itemsLabel}>{t("preview.products", { count: order.pickup.items.length })}</Text>
            {order.pickup.items.map((item, index) => (
              <Text key={`${item.productId}-${index}`} style={styles.itemText}>
                {itemLine(item)}
              </Text>
            ))}
          </ScrollView>

          <Pressable
            style={[styles.acceptButton, accepting && { opacity: 0.6 }]}
            onPress={() => onAccept(order.orderId)}
            disabled={accepting}
            accessibilityRole="button"
            accessibilityLabel={t("preview.acceptA11y")}
          >
            {accepting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.acceptText}>{t("preview.accept")}</Text>
            )}
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  map: { flex: 1 },
  mapCredit: { position: "absolute", right: 8, bottom: CREDIT_BOTTOM },
  closeButton: {
    position: "absolute",
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  mapNote: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  mapNoteText: { fontFamily: fontFamily.medium, fontSize: 13, color: INK },
  panel: {
    maxHeight: "70%", // the map keeps the rest, also with large text (RID-76)
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 4, // SheetHandle adds the top space
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -3 },
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  fare: { fontFamily: fontFamily.bold, fontSize: 24, color: GREEN },
  stopRow: { flexDirection: "row", alignItems: "flex-start" },
  spine: { width: 20, alignItems: "center", alignSelf: "stretch" },
  stopDot: { width: 14, height: 14, borderRadius: 7, marginTop: 4 },
  spineLine: { flex: 1, width: 2, backgroundColor: "#D8D8D8", marginVertical: 2 },
  stopText: { flex: 1, paddingLeft: 10, paddingBottom: 12 },
  stopTitle: { fontFamily: fontFamily.bold, fontSize: 16, color: INK },
  stopAddress: { fontFamily: fontFamily.medium, fontSize: 13, color: MUTED, lineHeight: 18 },
  afterAccept: { fontFamily: fontFamily.medium, fontSize: 13, color: MUTED, lineHeight: 18, marginBottom: 8 },
  stopDistance: { fontFamily: fontFamily.semiBold, fontSize: 14, color: INK, paddingLeft: 8 },
  itemsLabel: { fontFamily: fontFamily.semiBold, fontSize: 13, color: MUTED, marginTop: 4, marginBottom: 6 },
  itemText: { fontFamily: fontFamily.medium, fontSize: 15, color: INK, lineHeight: 22 },
  acceptButton: {
    marginTop: 14,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: GREEN,
    alignItems: "center",
    justifyContent: "center",
  },
  acceptText: { fontFamily: fontFamily.bold, fontSize: 16, color: "#FFFFFF" },
});
