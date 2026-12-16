import { describe, expect, it, jest } from "@jest/globals";

import { scrollToShow } from "@/hooks/useFormKeyboard";
import { checkPasswordReset, passwordResetError } from "@/lib/riderAuthApi";

jest.mock("@/lib/api", () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));

const good = { email: "rider@example.com", code: "012345", password: "newpass12", confirm: "newpass12" };

describe("checkPasswordReset", () => {
  it("passes a full, matching draft", () => {
    expect(checkPasswordReset(good)).toEqual({});
  });

  it("names each bad field", () => {
    expect(checkPasswordReset({ email: "x", code: "12a", password: "short", confirm: "" })).toEqual({
      email: "login.invalidEmail",
      code: "forgot.codeInvalid",
      password: "register.passwordShort",
    });
    expect(checkPasswordReset({ ...good, confirm: "other123" })).toEqual({ confirm: "forgot.mismatch" });
    // Trimmed like log in: spaces alone don't make a long enough password.
    expect(checkPasswordReset({ ...good, password: " newpass12 ", confirm: "newpass12" })).toEqual({});
    expect(checkPasswordReset({ ...good, password: "   abc    ", confirm: "   abc    " })).toEqual({
      password: "register.passwordShort",
    });
  });
});

describe("passwordResetError", () => {
  const status = (s: number) => ({ response: { status: s } });
  it("maps server answers to our own words", () => {
    expect(passwordResetError(status(404), "send")).toBe("forgot.noAccount");
    expect(passwordResetError(status(400), "reset")).toBe("forgot.codeExpired");
    expect(passwordResetError(status(422), "send")).toBe("login.invalidEmail");
    expect(passwordResetError(status(429), "reset")).toBe("errors.rate");
    expect(passwordResetError({ networkError: true }, "send")).toBe("login.noServer");
    expect(passwordResetError(status(503), "send")).toBe("forgot.sendFailed");
    expect(passwordResetError(status(500), "reset")).toBe("forgot.resetFailed");
  });
});

describe("scrollToShow", () => {
  // Visible scroll area from y=100 to y=500.
  it("leaves a visible field alone", () => {
    expect(scrollToShow(0, 200, 50, 100, 400)).toBeNull();
  });
  it("scrolls down to a field under the keyboard", () => {
    expect(scrollToShow(40, 600, 50, 100, 400)).toBe(40 + 166);
  });
  it("scrolls up to a field above the area, never below 0", () => {
    expect(scrollToShow(30, 50, 50, 100, 400)).toBe(0);
    expect(scrollToShow(300, 50, 50, 100, 400)).toBe(234);
  });
  it("keeps the top of a field taller than the area in view", () => {
    expect(scrollToShow(0, 300, 600, 100, 400)).toBe(184);
  });
});
