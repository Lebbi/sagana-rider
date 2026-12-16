/**
 * app/forgot-password.tsx — Sagana Rider
 *
 * Forgot password (RID-51), on the same endpoints as the Buyer and Farmer apps:
 * step 1 emails a 6-digit code (POST /api/password/forgot), step 2 sets a new
 * password with it (POST /api/password/reset), then back to log in.
 */

import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { showSaganaToast } from "@/components/ui/saganaToastConfig";
import { buyerLoginDesign as d, manrope } from "@/constants/buyerLoginDesign";
import { useFormKeyboard } from "@/hooks/useFormKeyboard";
import { useT } from "@/lib/i18n";
import {
  checkPasswordReset,
  passwordResetError,
  requestPasswordReset,
  resetPassword,
  type PasswordResetDraft,
  type PasswordResetField,
} from "@/lib/riderAuthApi";

type Errors = Partial<Record<PasswordResetField, string>>;

export default function RiderForgotPasswordScreen() {
  const router = useRouter();
  const t = useT();
  const { rootRef, scrollRef, paddingBottom, onScroll } = useFormKeyboard();
  const params = useLocalSearchParams<{ email?: string }>();

  const [step, setStep] = useState<"send" | "reset">("send");
  const [draft, setDraft] = useState<PasswordResetDraft>({
    email: typeof params.email === "string" ? params.email : "",
    code: "",
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const update = (field: PasswordResetField, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const sendCode = async () => {
    setErrorMessage("");
    const emailError = checkPasswordReset(draft).email;
    if (emailError) {
      setErrors({ email: t(emailError) });
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(draft.email.trim());
      if (!mountedRef.current) return;
      setErrors({});
      setStep("reset");
      showSaganaToast({ type: "success", text1: t("forgot.sent") });
    } catch (error: unknown) {
      if (mountedRef.current) setErrorMessage(t(passwordResetError(error, "send")));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const savePassword = async () => {
    setErrorMessage("");
    const found = checkPasswordReset(draft);
    if (Object.keys(found).length) {
      const translated: Errors = {};
      for (const [field, key] of Object.entries(found)) {
        translated[field as PasswordResetField] = t(key);
      }
      setErrors(translated);
      return;
    }
    setLoading(true);
    try {
      await resetPassword(draft);
      showSaganaToast({ type: "success", text1: t("forgot.done") });
      router.replace("/login");
    } catch (error: unknown) {
      if (mountedRef.current) setErrorMessage(t(passwordResetError(error, "reset")));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const isSend = step === "send";

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={d.screenBg} />
      <AuthCornerOrnaments />
      <SafeAreaView ref={rootRef} style={styles.safeArea} edges={["top", "bottom"]}>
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
            <View style={styles.hero}>
              <LoginText style={styles.title} accessibilityRole="header">
                {t("forgot.title")}
              </LoginText>
              <LoginText style={styles.subtitle}>
                {isSend
                  ? t("forgot.requestBody")
                  : t("forgot.resetBody", { email: draft.email.trim() })}
              </LoginText>
            </View>

            {isSend ? (
              <AuthField label={t("login.email")} required error={errors.email}>
                <LoginTextInput
                  style={errors.email ? styles.textInputError : undefined}
                  value={draft.email}
                  onChangeText={(v) => update("email", v)}
                  keyboardType="email-address"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </AuthField>
            ) : (
              <>
                <AuthField label={t("forgot.code")} required error={errors.code}>
                  <LoginTextInput
                    style={errors.code ? styles.textInputError : undefined}
                    value={draft.code}
                    onChangeText={(v) => update("code", v.replace(/\D/g, ""))}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={6}
                  />
                </AuthField>

                <AuthField label={t("forgot.newPassword")} required error={errors.password}>
                  <View>
                    <LoginTextInput
                      style={[
                        styles.textInputWithIcon,
                        errors.password ? styles.textInputError : undefined,
                      ]}
                      value={draft.password}
                      onChangeText={(v) => update("password", v)}
                      secureTextEntry={!showPassword}
                      autoComplete="new-password"
                      autoCapitalize="none"
                    />
                    <SaganaPressable
                      style={styles.eyeButton}
                      onPress={() => setShowPassword((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword ? t("login.hidePassword") : t("login.showPassword")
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

                <AuthField label={t("forgot.confirmPassword")} required error={errors.confirm}>
                  <LoginTextInput
                    style={errors.confirm ? styles.textInputError : undefined}
                    value={draft.confirm}
                    onChangeText={(v) => update("confirm", v)}
                    secureTextEntry={!showPassword}
                    autoComplete="new-password"
                    autoCapitalize="none"
                  />
                </AuthField>
              </>
            )}

            {errorMessage ? (
              <View
                style={styles.errorBanner}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
              >
                <Ionicons name="alert-circle" size={16} color={d.required} />
                <LoginText style={styles.errorBannerText}>{errorMessage}</LoginText>
              </View>
            ) : null}

            <SaganaPressable
              style={styles.primaryButton}
              onPress={isSend ? sendCode : savePassword}
              disabled={loading}
              accessibilityRole="button"
              accessibilityState={{ disabled: loading, busy: loading }}
              accessibilityLabel={t(isSend ? "forgot.sendCode" : "forgot.save")}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <LoginText style={styles.primaryButtonText}>
                  {t(isSend ? "forgot.sendCode" : "forgot.save")}
                </LoginText>
              )}
            </SaganaPressable>

            {isSend ? null : (
              <SaganaPressable
                style={styles.link}
                onPress={sendCode}
                disabled={loading}
                accessibilityRole="button"
              >
                <LoginText style={styles.linkText}>{t("forgot.resend")}</LoginText>
              </SaganaPressable>
            )}

            <SaganaPressable
              style={styles.link}
              onPress={() => router.replace("/login")}
              disabled={loading}
              accessibilityRole="link"
            >
              <LoginText style={styles.linkText}>{t("login.backToLogin")}</LoginText>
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
    justifyContent: "center",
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
  eyeButton: {
    position: "absolute",
    right: 2,
    top: 0,
    width: 48,
    height: d.controlHeight,
    alignItems: "center",
    justifyContent: "center",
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
    minHeight: d.controlHeight,
    borderRadius: d.radius,
    backgroundColor: d.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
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
    fontFamily: manrope.semiBold,
    fontSize: 14,
    color: d.primary,
    textDecorationLine: "underline",
  },
});
