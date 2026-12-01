import { describe, expect, it } from "vitest";
import { DEFAULT_EXERCISE_LIMITS, validateExerciseLimits } from "./exercise-limits-fields";

describe("validateExerciseLimits: bộ nhớ", () => {
  it("dưới 64 MB bị chặn ngay trên form (backend trả 400)", () => {
    expect(validateExerciseLimits({ ...DEFAULT_EXERCISE_LIMITS, memoryLimit: "32" }).memoryLimit).toBeTruthy();
    expect(validateExerciseLimits({ ...DEFAULT_EXERCISE_LIMITS, memoryLimit: "63" }).memoryLimit).toBeTruthy();
  });

  it("từ 64 tới 1500 MB hợp lệ", () => {
    expect(validateExerciseLimits({ ...DEFAULT_EXERCISE_LIMITS, memoryLimit: "64" }).memoryLimit).toBeUndefined();
    expect(validateExerciseLimits({ ...DEFAULT_EXERCISE_LIMITS, memoryLimit: "1500" }).memoryLimit).toBeUndefined();
  });
});
