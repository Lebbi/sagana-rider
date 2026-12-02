import { describe, expect, it, jest } from "@jest/globals";
import api from "@/lib/api";
import { changePassword, fieldErrors, isNotDeployed } from "../accountApi";

jest.mock("@/lib/api", () => ({ __esModule: true, default: { put: jest.fn(), patch: jest.fn() } }));

describe("change password (APP-118)", () => {
  it("sends the contract's field names", async () => {
    (api.put as jest.Mock<(...a: unknown[]) => Promise<unknown>>).mockResolvedValue({ data: {} });
    await changePassword("old", "newpass", "newpass");
    expect(api.put).toHaveBeenCalledWith("/user/password", {
      current_password: "old",
      password: "newpass",
      password_confirmation: "newpass",
    });
  });

  it("reads Laravel 422 errors and spots an undeployed route", () => {
    const wrong = { response: { status: 422, data: { errors: { current_password: ["Your current password is not correct."] } } } };
    expect(fieldErrors(wrong)).toEqual({ current_password: "Your current password is not correct." });
    expect(fieldErrors(new Error("network"))).toEqual({});
    expect(isNotDeployed({ response: { status: 404 } })).toBe(true);
    expect(isNotDeployed(wrong)).toBe(false);
  });
});
