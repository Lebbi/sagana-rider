/**
 * app/register.tsx — Sagana Rider
 *
 * Rider application. Posts to POST /api/rider/register (public, multipart).
 * A 201 means the owner still has to approve the rider, so no session is
 * created here; the applicant lands on the pending screen.
 */

import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { SaganaImage } from "@/components/ui/SaganaImage";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  AuthCornerOrnaments,
  AuthField,
  LoginText,
  LoginTextInput,
} from "@/components/auth/BuyerAuthUi";
import { LanguageLink } from "@/components/auth/LanguageLink";
import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { buyerLoginDesign as d, manrope } from "@/constants/buyerLoginDesign";
import { useFormKeyboard } from "@/hooks/useFormKeyboard";
import { useT, type TextKey } from "@/lib/i18n";
import { tidyPhilippineMobile } from "@/lib/phoneNumber";
import {
  APPLICATION_STEPS,
  checkRiderApplication,
  firstStepWithError,
  needsPlate,
  riderRegister,
  type ApplicationPhotoField,
  type RiderApplicationDraft,
  type RiderApplicationField,
} from "@/lib/riderAuthApi";
import type { VehicleType } from "@/lib/riderProfileApi";

const VEHICLE_OPTIONS: {
  value: VehicleType;
  label: TextKey;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  // A different icon for each two- and three-wheeler, so they can be told apart (RID-57).
  { value: "motorcycle", label: "vehicle.motorcycle", icon: "motorcycle" },
  { value: "scooter", label: "vehicle.scooter", icon: "moped" },
  { value: "car", label: "vehicle.car", icon: "directions-car" },
  { value: "bicycle", label: "vehicle.bicycle", icon: "pedal-bike" },
  { value: "tricycle", label: "vehicle.tricycle", icon: "electric-rickshaw" },
];

const PHOTO_FIELDS: {
  field: ApplicationPhotoField;
  label: TextKey;
  a11y: TextKey;
  hint?: TextKey;
  selfie?: true;
}[] = [
  { field: "license_photo", label: "register.license", a11y: "register.photoA11y" },
  { field: "nbi_clearance_photo", label: "register.nbi", a11y: "register.nbiA11y", hint: "register.nbiHint" },
  { field: "selfie_photo", label: "register.selfie", a11y: "register.selfieA11y", hint: "register.selfieHint", selfie: true },
];

const EMPTY_DRAFT: RiderApplicationDraft = {
  name: "",
  email: "",
  password: "",
  phone_number: "",
  vehicle_type: null,
  vehicle_plate_number: "",
  license_photo: null,
  nbi_clearance_photo: null,
  selfie_photo: null,
};

type FieldErrors = Partial<Record<RiderApplicationField, string>>;

// One label per APPLICATION_STEPS entry.
const STEP_LABELS: TextKey[] = [
  "register.stepDetails",
  "register.stepVehicle",
  "register.stepPhotos",
];
const STEP_COUNT = APPLICATION_STEPS.length;

export default function RiderRegisterScreen() {
  const router = useRouter();
  const t = useT();

  const [draft, setDraft] = useState<RiderApplicationDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState(0);
  const isLastStep = step === STEP_COUNT - 1;
  const stepLabel = (i: number) =>
    `${t("register.stepOf", { current: i + 1, total: STEP_COUNT })}: ${t(STEP_LABELS[i])}`;
  const stepText = stepLabel(step);

  const { rootRef, scrollRef, paddingBottom, onScroll } = useFormKeyboard();
  const mountedRef = useRef(true);
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const goToStep = (next: number) => {
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(stepLabel(next));
  };

  // Android back steps back through the form instead of leaving it, so typed values stay.
  useEffect(() => {
    if (step === 0) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!sending) goToStep(step - 1);
      return true;
    });
    return () => sub.remove();
  });

  const update = <K extends RiderApplicationField>(
    field: K,
    value: RiderApplicationDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const pickPhoto = async (
    field: ApplicationPhotoField,
    source: "camera" | "library",
  ) => {
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setFieldErrors((prev) => ({
          ...prev,
          [field]: t("register.cameraNeeded"),
        }));
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.6,
      ...(field === "selfie_photo"
        ? { cameraType: ImagePicker.CameraType.front }
        : {}),
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets?.[0];
    if (!asset) return;
    const type = asset.mimeType ?? "image/jpeg";
    update(field, {
      uri: asset.uri,
      name: asset.fileName ?? `${field}.${type.split("/")[1] ?? "jpg"}`,
      type,
      size: asset.fileSize,
    });
  };

  const handleSubmit = async () => {
    setErrorMessage("");
    const check = checkRiderApplication(draft);
    if (!check.ok) {
      const translated: FieldErrors = {};
      for (const [field, key] of Object.entries(check.errors)) {
        translated[field as RiderApplicationField] = t(key);
      }
      setFieldErrors(translated);
      setErrorMessage(t("login.fixErrors"));
      const errorStep = firstStepWithError(translated);
      if (errorStep >= 0 && errorStep !== step) goToStep(errorStep);
      return;
    }

    setSending(true);
    try {
      await riderRegister(check.application);
      router.replace("/pending");
    } catch (error: unknown) {
      const err = error as {
        response?: {
          status?: number;
          data?: { message?: string; errors?: Record<string, string[]> };
        };
        networkError?: boolean;
      };
      const status = err.response?.status;
      let message = t("register.failed");
      if (status === 422) {
        const serverErrors: FieldErrors = {};
        for (const [field, messages] of Object.entries(
          err.response?.data?.errors ?? {},
        )) {
          if (field in EMPTY_DRAFT) {
            serverErrors[field as RiderApplicationField] = messages[0];
          }
        }
        setFieldErrors(serverErrors);
        const errorStep = firstStepWithError(serverErrors);
        if (mountedRef.current && errorStep >= 0 && errorStep !== step) {
          goToStep(errorStep);
        }
        message = Object.keys(serverErrors).length
          ? t("login.fixErrors")
          : (err.response?.data?.message ?? message);
      } else if (status === 429) {
        message = t("errors.rate");
      } else if (err.networkError) {
        message = t("login.noServer");
      }
      if (!mountedRef.current) return;
      setErrorMessage(message);
      Alert.alert(t("register.failedTitle"), message);
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  // Next checks only this step's fields; the full check runs again on submit.
  const handleNext = () => {
    const check = checkRiderApplication(draft);
    const stepErrors: FieldErrors = {};
    if (!check.ok) {
      for (const field of APPLICATION_STEPS[step]) {
        const key = check.errors[field];
        if (key) stepErrors[field] = t(key);
      }
    }
    setFieldErrors(stepErrors);
    if (Object.keys(stepErrors).length) {
      setErrorMessage(t("login.fixErrors"));
      return;
    }
    setErrorMessage("");
    goToStep(step + 1);
  };

  const plateNeeded = needsPlate(draft.vehicle_type);

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={d.screenBg} />
      <AuthCornerOrnaments />
      <SafeAreaView ref={rootRef} style={styles.safeArea} edges={["top", "bottom"]}>
        <View
          style={styles.progressTrack}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={stepText}
          accessibilityValue={{ min: 1, max: STEP_COUNT, now: step + 1 }}
        >
          <View
            style={[
              styles.progressFill,
              { width: `${((step + 1) / STEP_COUNT) * 100}%` },
            ]}
          />
        </View>
        {/* Android: padded by useFormKeyboard instead (RID-52). */}
        <KeyboardAvoidingView
          style={[styles.flex, { paddingBottom }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={100}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <LanguageLink style={styles.languageLink} />
            <View style={styles.hero}>
              <LoginText style={styles.title}>{t("register.title")}</LoginText>
              <LoginText style={styles.subtitle}>
                {t("register.subtitle")}
              </LoginText>
              <LoginText style={styles.stepText} accessibilityRole="header">
                {stepText}
              </LoginText>
            </View>

            {step === 0 ? (
              <>
                <AuthField
                  label={t("register.name")}
                  required
                  error={fieldErrors.name}
                >
                  <LoginTextInput
                    style={fieldErrors.name ? styles.textInputError : undefined}
                    value={draft.name}
                    onChangeText={(v) => update("name", v)}
                    autoCapitalize="words"
                    autoComplete="name"
                    maxLength={255}
                  />
                </AuthField>

                <AuthField
                  label={t("login.email")}
                  required
                  error={fieldErrors.email}
                >
                  <LoginTextInput
                    style={
                      fieldErrors.email ? styles.textInputError : undefined
                    }
                    value={draft.email}
                    onChangeText={(v) => update("email", v)}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect={false}
                  />
                </AuthField>

                <AuthField
                  label={t("login.password")}
                  required
                  error={fieldErrors.password}
                >
                  <View>
                    <LoginTextInput
                      style={[
                        styles.textInputWithIcon,
                        fieldErrors.password
                          ? styles.textInputError
                          : undefined,
                      ]}
                      value={draft.password}
                      onChangeText={(v) => update("password", v)}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete="new-password"
                    />
                    <SaganaPressable
                      style={styles.eyeButton}
                      hitSlop={8}
                      onPress={() => setShowPassword((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword
                          ? t("login.hidePassword")
                          : t("login.showPassword")
                      }
                    >
                      <Ionicons
                        name={showPassword ? "eye-off" : "eye"}
                        size={20}
                        color={d.primary}
                      />
                    </SaganaPressable>
                  </View>
                </AuthField>

                <AuthField
                  label={t("register.phone")}
                  required
                  error={fieldErrors.phone_number}
                >
                  <LoginTextInput
                    style={
                      fieldErrors.phone_number
                        ? styles.textInputError
                        : undefined
                    }
                    value={draft.phone_number}
                    onChangeText={(v) => update("phone_number", v)}
                    onBlur={() =>
                      update(
                        "phone_number",
                        tidyPhilippineMobile(draft.phone_number),
                      )
                    }
                    placeholder="0917 123 4567"
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    maxLength={20}
                  />
                </AuthField>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <AuthField
                  label={t("register.vehicle")}
                  required
                  error={fieldErrors.vehicle_type}
                >
                  <View style={styles.vehicleRow}>
                    {VEHICLE_OPTIONS.map((opt) => {
                      const selected = draft.vehicle_type === opt.value;
                      return (
                        <SaganaPressable
                          key={opt.value}
                          style={[
                            styles.vehicleChip,
                            selected ? styles.vehicleChipActive : {},
                          ]}
                          onPress={() => update("vehicle_type", opt.value)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={t("editProfile.select", {
                            vehicle: t(opt.label),
                          })}
                        >
                          <MaterialIcons
                            name={opt.icon}
                            size={16}
                            color={selected ? d.onPrimary : d.primary}
                          />
                          <LoginText
                            style={[
                              styles.vehicleChipText,
                              selected
                                ? styles.vehicleChipTextActive
                                : undefined,
                            ]}
                          >
                            {t(opt.label)}
                          </LoginText>
                        </SaganaPressable>
                      );
                    })}
                  </View>
                </AuthField>

                {plateNeeded ? (
                  <AuthField
                    label={t("register.plate")}
                    required
                    error={fieldErrors.vehicle_plate_number}
                  >
                    <LoginTextInput
                      style={
                        fieldErrors.vehicle_plate_number
                          ? styles.textInputError
                          : undefined
                      }
                      value={draft.vehicle_plate_number}
                      onChangeText={(v) => update("vehicle_plate_number", v)}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={20}
                    />
                  </AuthField>
                ) : null}
              </>
            ) : null}

            {isLastStep
              ? PHOTO_FIELDS.map(({ field, label, a11y, hint, selfie }) => {
                  const photo = draft[field];
                  return (
                    <AuthField
                      key={field}
                      label={t(label)}
                      required
                      error={fieldErrors[field]}
                    >
                      {hint ? (
                        <LoginText style={styles.photoHint}>{t(hint)}</LoginText>
                      ) : null}
                      {photo ? (
                        <SaganaImage
                          source={{ uri: photo.uri }}
                          style={[
                            styles.photoPreview,
                            selfie ? styles.selfiePreview : undefined,
                          ]}
                          contentFit="cover"
                          accessibilityLabel={t(a11y)}
                        />
                      ) : null}
                      <View style={styles.photoButtons}>
                        <SaganaPressable
                          style={styles.secondaryButton}
                          onPress={() => pickPhoto(field, "camera")}
                          disabled={sending}
                          accessibilityRole="button"
                        >
                          <Ionicons name="camera" size={18} color={d.primary} />
                          <LoginText style={styles.secondaryButtonText}>
                            {t(
                              selfie
                                ? "register.takeSelfie"
                                : "register.takePhoto",
                            )}
                          </LoginText>
                        </SaganaPressable>
                        {selfie ? null : (
                          <SaganaPressable
                            style={styles.secondaryButton}
                            onPress={() => pickPhoto(field, "library")}
                            disabled={sending}
                            accessibilityRole="button"
                          >
                            <Ionicons
                              name="images"
                              size={18}
                              color={d.primary}
                            />
                            <LoginText style={styles.secondaryButtonText}>
                              {t("register.choosePhoto")}
                            </LoginText>
                          </SaganaPressable>
                        )}
                      </View>
                    </AuthField>
                  );
                })
              : null}

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={d.required} />
                <LoginText style={styles.errorBannerText}>
                  {errorMessage}
                </LoginText>
              </View>
            ) : null}

            <SaganaPressable
              style={[
                styles.primaryButton,
                sending ? styles.primaryButtonBusy : {},
              ]}
              onPress={isLastStep ? handleSubmit : handleNext}
              disabled={sending}
              accessibilityRole="button"
              accessibilityState={{ disabled: sending, busy: sending }}
              accessibilityLabel={t(
                isLastStep ? "register.submit" : "register.next",
              )}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <LoginText style={styles.primaryButtonText}>
                  {t(isLastStep ? "register.submit" : "register.next")}
                </LoginText>
              )}
            </SaganaPressable>

            {step > 0 ? (
              <SaganaPressable
                style={[styles.secondaryButton, styles.backButton]}
                onPress={() => goToStep(step - 1)}
                disabled={sending}
                accessibilityRole="button"
              >
                <Ionicons name="arrow-back" size={18} color={d.primary} />
                <LoginText style={styles.secondaryButtonText}>
                  {t("common.back")}
                </LoginText>
              </SaganaPressable>
            ) : null}

            <SaganaPressable
              style={styles.link}
              onPress={() => router.replace("/login")}
              disabled={sending}
              accessibilityRole="link"
            >
              <LoginText style={styles.linkText}>
                {t("register.haveAccount")}
              </LoginText>
            </SaganaPressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: d.screenBg,
  },
  safeArea: {
    flex: 1,
    backgroundColor: d.screenBg,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: d.horizontalPadding,
    paddingTop: 20,
    paddingBottom: 28,
  },
  progressTrack: {
    height: 4,
    backgroundColor: d.inputBorder,
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#127942",
  },
  stepText: {
    fontFamily: manrope.bold,
    fontSize: 14,
    color: "#127942",
    marginTop: 12,
  },
  backButton: {
    flex: 0,
    marginBottom: 14,
  },
  // A row of its own: the title below is too wide to share one with it.
  languageLink: {
    alignSelf: "flex-end",
    marginTop: -20,
    marginRight: -8,
  },
  hero: {
    alignItems: "center",
    marginBottom: 24,
  },
  title: {
    fontFamily: manrope.extraBold,
    fontSize: d.titleSize,
    color: d.primary,
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: manrope.medium,
    fontSize: d.subtitleSize,
    color: d.subtitle,
    textAlign: "center",
    lineHeight: 20,
  },
  textInputWithIcon: {
    paddingRight: 52,
  },
  textInputError: {
    borderColor: d.required,
  },
  // Touch targets are at least 48 dp in the view itself, not only via hitSlop (RID-55).
  eyeButton: {
    position: "absolute",
    right: 2,
    top: 0,
    width: 48,
    height: d.controlHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  vehicleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  vehicleChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: d.radius,
    borderWidth: 1,
    borderColor: d.inputBorder,
    backgroundColor: d.inputBg,
  },
  vehicleChipActive: {
    backgroundColor: d.primary,
    borderColor: d.primary,
  },
  vehicleChipText: {
    fontFamily: manrope.semiBold,
    fontSize: 14,
    color: d.primary,
  },
  vehicleChipTextActive: {
    color: d.onPrimary,
  },
  photoPreview: {
    width: "100%",
    aspectRatio: 1.6,
    borderRadius: d.radius,
    marginBottom: 10,
    backgroundColor: d.inputBg,
  },
  selfiePreview: {
    width: "60%",
    aspectRatio: 0.8,
    alignSelf: "center",
  },
  photoHint: {
    fontFamily: manrope.medium,
    fontSize: 13,
    color: d.subtitle,
    marginBottom: 8,
  },
  photoButtons: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: d.controlHeight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: d.radius,
    borderWidth: 1,
    borderColor: d.primary,
    backgroundColor: d.inputBg,
  },
  // Wraps inside the button's padding instead of running into its edge (RID-57).
  secondaryButtonText: {
    flexShrink: 1,
    textAlign: "center",
    fontFamily: manrope.bold,
    fontSize: 14,
    color: d.primary,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: d.fieldGap,
    paddingHorizontal: 4,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: manrope.medium,
    fontSize: 13,
    color: d.required,
    lineHeight: 18,
  },
  primaryButton: {
    height: d.controlHeight,
    borderRadius: d.radius,
    backgroundColor: d.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  primaryButtonBusy: {
    opacity: 0.7,
  },
  primaryButtonText: {
    fontFamily: manrope.bold,
    fontSize: d.buttonTextSize,
    color: "#FFFFFF",
  },
  link: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  linkText: {
    fontFamily: manrope.bold,
    fontSize: d.bodySize,
    color: d.primary,
    textDecorationLine: "underline",
  },
});
