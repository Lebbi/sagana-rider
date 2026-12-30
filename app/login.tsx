/**
 * app/login.tsx — Sagana Rider
 *
 * Email + password login for riders only. Calls the dedicated
 * POST /api/rider/login endpoint:
 *   - 200 → rider home
 *   - 403 NOT_A_RIDER → "not registered as a rider" message
 *   - 403 RIDER_PENDING → application pending screen
 *   - 403 RIDER_SUSPENDED / RIDER_INACTIVE / RIDER_BLOCKED → account status message
 *   - 401 → invalid credentials
 * Errors show once, in the line above Log in (RID-54); "Apply here" stays pinned
 * under the form so an error can't push it off a small screen.
 */

import { Ionicons } from "@expo/vector-icons";
import { SaganaImage } from "@/components/ui/SaganaImage";
import { Redirect, useRouter } from "expo-router";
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
import { LanguageLink } from "@/components/auth/LanguageLink";
import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { BrandAssets } from "@/constants/BrandAssets";
import { buyerLoginDesign as d, manrope } from "@/constants/buyerLoginDesign";
import { useUser } from "@/context/UserContext";
import { useFormKeyboard } from "@/hooks/useFormKeyboard";
import { setAuthToken } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { riderLogin } from "@/lib/riderAuthApi";
import { getErrorMessage } from "@/utils/errorHandler";

import AsyncStorage from "@react-native-async-storage/async-storage";

export default function RiderLoginScreen() {
  const router = useRouter();
  const t = useT();
  const { user, loadingUser, setUser } = useUser();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const { rootRef, scrollRef, paddingBottom, onScroll } = useFormKeyboard();
  const mountedRef = useRef(true);
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Already logged in → straight to rider home
  if (!loadingUser && user) {
    return <Redirect href={{ pathname: "/tabs" }} />;
  }

  const validateEmail = (value: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const validatePassword = (value: string) => {
    if (!value) return t("login.passwordRequired");
    if (value.length < 6) return t("login.passwordShort");
    return "";
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (value.trim() && !validateEmail(value)) {
      setEmailError(t("login.invalidEmail"));
    } else {
      setEmailError("");
    }
  };

  const handleLogin = async () => {
    setErrorMessage("");
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    const nextEmailError = !validateEmail(trimmedEmail)
      ? t("login.invalidEmail")
      : "";
    const nextPasswordError = validatePassword(trimmedPassword);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) {
      setErrorMessage(t("login.fixErrors"));
      return;
    }

    try {
      setLoading(true);
      const result = await riderLogin(trimmedEmail, trimmedPassword);

      // Persist session (same keys the UserContext/api restore reads)
      await setAuthToken(result.token, result.expires_at);
      await AsyncStorage.setItem("user_id", String(result.user.id));
      await AsyncStorage.setItem("user", JSON.stringify(result.user));
      setUser(result.user as never);

      router.replace("/tabs" as never);
    } catch (error: unknown) {
      const err = error as {
        response?: { status?: number; data?: { message?: string; error?: string } };
        message?: string;
        code?: string;
      };
      let errorMsg = t("login.failed");

      if (err?.response?.status === 403) {
        const code = err.response.data?.error ?? "";
        if (code === "RIDER_PENDING") {
          router.replace("/pending");
          return;
        }
        if (code === "ACCOUNT_SUSPENDED") {
          const suspended = getErrorMessage(err);
          errorMsg = `${suspended.title}. ${suspended.message}`;
        } else if (code === "NOT_A_RIDER") {
          errorMsg = t("login.notRider");
        } else if (code === "RIDER_SUSPENDED") {
          errorMsg = t("login.suspended");
        } else if (code === "RIDER_INACTIVE") {
          errorMsg = t("login.inactive");
        } else {
          errorMsg = err.response.data?.message ?? t("login.noAccess");
        }
      } else if (err?.response?.status === 401) {
        errorMsg = t("login.wrongCredentials");
      } else if (
        err?.message?.includes("Network") ||
        err?.code === "ECONNREFUSED"
      ) {
        errorMsg = t("login.noServer");
      } else if (err?.response?.data?.message) {
        errorMsg = err.response.data.message;
      }

      setErrorMessage(errorMsg);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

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
            <LanguageLink style={styles.languageLink} />
            <View style={styles.hero}>
              <View style={styles.logoCircle}>
                <SaganaImage
                  source={BrandAssets.iconLogo}
                  style={styles.logoIcon}
                  tintColor={d.logoOnPrimary}
                  contentFit="contain"
                  accessibilityLabel={t("login.logoA11y")}
                />
              </View>
              <LoginText style={styles.title}>{t("login.title")}</LoginText>
              <LoginText style={styles.subtitle}>
                {t("login.welcome")}
              </LoginText>
            </View>

            <View style={styles.form}>
              <AuthField label={t("login.email")} required error={emailError}>
                <LoginTextInput
                  style={emailError ? styles.textInputError : undefined}
                  placeholder=""
                  value={email}
                  onChangeText={handleEmailChange}
                  keyboardType="email-address"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </AuthField>

              <AuthField label={t("login.password")} required error={passwordError}>
                <View>
                  <LoginTextInput
                    style={[
                      styles.textInputWithIcon,
                      passwordError ? styles.textInputError : undefined,
                    ]}
                    placeholder=""
                    value={password}
                    onChangeText={(v) => {
                      setPassword(v);
                      setPasswordError(validatePassword(v));
                    }}
                    secureTextEntry={!showPassword}
                    autoComplete="current-password"
                    autoCapitalize="none"
                  />
                  <SaganaPressable
                    style={styles.eyeButton}
                    hitSlop={8}
                    onPress={() => setShowPassword((v) => !v)}
                    disabled={loading}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off" : "eye"}
                      size={20}
                      color={d.primary}
                    />
                  </SaganaPressable>
                </View>
              </AuthField>

              <SaganaPressable
                style={styles.forgotLink}
                onPress={() =>
                  router.push({ pathname: "/forgot-password", params: { email: email.trim() } })
                }
                disabled={loading}
                accessibilityRole="link"
              >
                <LoginText style={styles.forgotLinkText}>
                  {t("login.forgotPassword")}
                </LoginText>
              </SaganaPressable>

              {errorMessage ? (
                <View
                  style={styles.errorBanner}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  <Ionicons name="alert-circle" size={16} color={d.required} />
                  <LoginText style={styles.errorBannerText}>
                    {errorMessage}
                  </LoginText>
                </View>
              ) : null}

              <SaganaPressable
                style={styles.primaryButton}
                onPress={handleLogin}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={t("login.logIn")}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <LoginText style={styles.primaryButtonText}>{t("login.logIn")}</LoginText>
                )}
              </SaganaPressable>
            </View>
          </ScrollView>
          <SaganaPressable
            style={styles.applyLink}
            onPress={() => router.push("/register")}
            disabled={loading}
            accessibilityRole="link"
          >
            <LoginText style={styles.applyLinkText}>{t("login.apply")}</LoginText>
          </SaganaPressable>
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
    paddingBottom: 12,
    justifyContent: "center",
  },
  // In the corner beside the logo, so it takes no height from the form.
  languageLink: {
    position: "absolute",
    top: 0,
    right: 16,
    zIndex: 1,
  },
  hero: {
    alignItems: "center",
    marginBottom: d.heroBottomSpacing,
  },
  logoCircle: {
    width: d.logoCircleSize,
    height: d.logoCircleSize,
    borderRadius: d.logoCircleSize / 2,
    backgroundColor: d.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: d.logoBottomSpacing,
  },
  logoIcon: {
    width: d.logoIconSize,
    height: d.logoIconSize,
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
  form: {
    width: "100%",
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
  // Tight under the password field so it adds little height (RID-54); 48 dp to tap (RID-55).
  forgotLink: {
    alignSelf: "flex-end",
    justifyContent: "center",
    minHeight: 48,
    marginTop: -d.fieldGap + 2,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  forgotLinkText: {
    fontFamily: manrope.semiBold,
    fontSize: 14,
    color: d.primary,
    textDecorationLine: "underline",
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
  primaryButtonText: {
    fontFamily: manrope.bold,
    fontSize: d.buttonTextSize,
    color: "#FFFFFF",
  },
  applyLink: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    marginBottom: 8,
  },
  // Smaller than fields and buttons (owner RID-47); the 48 dp row keeps it tappable (RID-55).
  applyLinkText: {
    fontFamily: manrope.semiBold,
    fontSize: 13,
    color: d.primary,
    textDecorationLine: "underline",
  },
});