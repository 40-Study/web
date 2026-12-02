import { describe, expect, it } from "vitest";
import { courseLevelLabel } from "./course-level";

describe("courseLevelLabel", () => {
  it("maps known backend levels to Vietnamese labels", () => {
    expect(courseLevelLabel("beginner")).toBe("Cơ bản");
    expect(courseLevelLabel("ALL_LEVELS")).toBe("Mọi trình độ");
  });

  it("returns inherited Object keys as plain text, never as a non-string value", () => {
    for (const key of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(typeof courseLevelLabel(key)).toBe("string");
      expect(courseLevelLabel(key)).toBe(key);
    }
  });

  it("shows unknown codes and empty placeholder", () => {
    expect(courseLevelLabel("expert")).toBe("expert");
    expect(courseLevelLabel(null)).toBe("—");
  });
});
