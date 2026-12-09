import { describe, expect, it } from "@jest/globals";
import {
  formatPhilippineMobileLocal,
  parsePhilippineMobile,
  tidyPhilippineMobile,
  toPhilippineMobileE164,
  toPhilippineMobileLocalDigits,
} from "../phoneNumber";

describe("parsePhilippineMobile", () => {
  it.each([
    "09171234567",
    "9171234567",
    "+63 917 123 4567",
    "639171234567",
    "+63-917-123-4567",
    "0917.123.4567",
    "(0917) 123-4567",
    "+63 (917) 123 4567",
    " 0917 123 4567 ",
  ])("accepts %s", (input) => {
    expect(parsePhilippineMobile(input)).toEqual({ national: "9171234567" });
  });

  it.each([
    ["", "required"],
    ["  - ", "required"],
    ["0917123456", "length"],
    ["091712345678", "length"],
    ["6391712345678", "length"],
    ["0917123456789", "length"],
    ["02 8123 4567", "prefix"],
    ["0817 123 4567", "prefix"],
    ["+63 817 123 4567", "prefix"],
  ])("rejects %j as %s", (input, error) => {
    expect(parsePhilippineMobile(input)).toEqual({ error });
  });
});

describe("formats", () => {
  it("shows 0917 123 4567 and sends +639171234567", () => {
    expect(formatPhilippineMobileLocal("9171234567")).toBe("0917 123 4567");
    expect(toPhilippineMobileE164("9171234567")).toBe("+639171234567");
  });

  it("tidies a valid number and leaves anything else as typed", () => {
    expect(tidyPhilippineMobile("+63-917-123-4567")).toBe("0917 123 4567");
    expect(tidyPhilippineMobile("12345")).toBe("12345");
  });

  it("sends GCash numbers as 09XXXXXXXXX", () => {
    expect(toPhilippineMobileLocalDigits("9171234567")).toBe("09171234567");
  });
});
