import { commandLabel, normalizeLocale } from "../common/I18n";

describe("Cardenveil i18n", () => {
  test("defaults to French and rejects unsupported locales", () => {
    expect(normalizeLocale()).toBe("fr");
    expect(normalizeLocale("de")).toBe("fr");
    expect(commandLabel("apply-damage")).toBe("Infliger des dégâts");
  });

  test("exposes English labels without changing command identifiers", () => {
    expect(commandLabel("apply-damage", "en")).toBe("Apply damage");
    expect(commandLabel("unknown-command", "en")).toBe("unknown-command");
  });
});
