import { beforeEach, expect, it, jest } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { getLanguage, setLanguage } from "@/lib/i18n";
import { LanguageLink } from "../LanguageLink";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const { act, create } = require("react-test-renderer");

beforeEach(() => setLanguage("tl"));

it("offers the other language, switches to it, and saves the choice", async () => {
  let tree: any;
  act(() => {
    tree = create(<LanguageLink />);
  });
  const link = () => tree.root.find((n: any) => n.props.accessibilityRole === "button" && n.props.onPress);
  const shown = () => tree.root.findAll((n: any) => n.type === "Text")[0].props.children;

  expect(shown()).toBe("English");
  expect(link().props.accessibilityLabel).toBe("Gawing English ang wika");

  await act(async () => link().props.onPress());
  expect(getLanguage()).toBe("en");
  expect(await AsyncStorage.getItem("sagana.language")).toBe("en");
  expect(shown()).toBe("Tagalog");
  expect(link().props.accessibilityLabel).toBe("Change the language to Tagalog");

  await act(async () => link().props.onPress());
  expect(getLanguage()).toBe("tl");
});
