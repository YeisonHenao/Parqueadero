import { describe, expect, it } from "vitest";
import { normalizeThemePreference, resolveIsDark } from "@/lib/theme";

describe("normalizeThemePreference", () => {
  it("acepta light, dark y system", () => {
    expect(normalizeThemePreference("light")).toBe("light");
    expect(normalizeThemePreference("dark")).toBe("dark");
    expect(normalizeThemePreference("system")).toBe("system");
  });

  it("retorna system para valores desconocidos o vacíos", () => {
    expect(normalizeThemePreference(null)).toBe("system");
    expect(normalizeThemePreference(undefined)).toBe("system");
    expect(normalizeThemePreference("invalid")).toBe("system");
  });
});

describe("resolveIsDark", () => {
  it("resuelve correctamente cada combinación de preferencia y sistema", () => {
    expect(resolveIsDark("light", true)).toBe(false);
    expect(resolveIsDark("light", false)).toBe(false);
    expect(resolveIsDark("dark", true)).toBe(true);
    expect(resolveIsDark("dark", false)).toBe(true);
    expect(resolveIsDark("system", true)).toBe(true);
    expect(resolveIsDark("system", false)).toBe(false);
  });
});
