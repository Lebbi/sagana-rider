import { StyleSheet, Text, View } from "react-native";

import { fontFamily } from "@/constants/FontTheme";
import { MaterialIcons } from "@/constants/IconTheme";
import { cashToCollect } from "@/lib/cashToCollect";
import { useT } from "@/lib/i18n";
import type { RiderOrder } from "@/types/maps";

/** What the rider must collect at the drop-off (RID-63). */
export function CashToCollectCard({ order }: { order: RiderOrder }) {
  const t = useT();
  const cash = cashToCollect(order);
  if (cash === null) {
    return (
      <View style={[styles.card, styles.noCash]} accessible>
        <MaterialIcons name="money-off" size={20} color="#4A4A4A" />
        <Text style={[styles.label, { color: "#4A4A4A" }]}>{t("delivery.noCash")}</Text>
      </View>
    );
  }
  return (
    <View style={styles.card} accessible>
      <MaterialIcons name="payments" size={22} color="#5C4300" />
      <Text style={styles.label}>{t("delivery.collectCash")}</Text>
      <Text style={styles.amount} numberOfLines={1}>{`₱${cash.toFixed(2)}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#C99700",
    backgroundColor: "#FFF3CD",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  noCash: { borderColor: "#D0D0D0", backgroundColor: "#F2F2F2" },
  label: { flex: 1, minWidth: 90, fontFamily: fontFamily.semiBold, fontSize: 13, color: "#5C4300" },
  amount: { fontFamily: fontFamily.bold, fontSize: 20, color: "#3D2C00", fontVariant: ["tabular-nums"] },
});
