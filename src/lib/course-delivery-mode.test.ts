import { describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { getErrorMessage } from "./error-messages";
import {
  DELIVERY_MODE_LABELS,
  NO_OPEN_CLASS_MESSAGE,
  isAlreadyEnrolledError,
  isHasOpenClassError,
  isNoOpenClassError,
  isNotCohortError,
  noOpenClassCourseId,
  normalizeDeliveryMode,
} from "./course-delivery-mode";

describe("normalizeDeliveryMode", () => {
  it("chỉ 'cohort' là học theo lớp; thiếu, null hoặc giá trị lạ (backend cũ) = tự học", () => {
    expect(normalizeDeliveryMode("cohort")).toBe("cohort");
    expect(normalizeDeliveryMode("self_paced")).toBe("self_paced");
    expect(normalizeDeliveryMode(undefined)).toBe("self_paced");
    expect(normalizeDeliveryMode(null)).toBe("self_paced");
    expect(normalizeDeliveryMode("hybrid")).toBe("self_paced");
  });

  it("nhãn đúng theo contract", () => {
    expect(DELIVERY_MODE_LABELS).toEqual({ self_paced: "Tự học", cohort: "Học theo lớp" });
  });
});

describe("nhận diện mã lỗi theo `code`", () => {
  it("mỗi hàm chỉ khớp đúng mã của nó và không khớp lỗi khác", () => {
    const noClass = new ApiError(409, "COURSE_NO_OPEN_CLASS", "x");
    const hasClass = new ApiError(409, "COURSE_HAS_OPEN_CLASS", "x");
    const notCohort = new ApiError(400, "COURSE_NOT_COHORT", "x");
    const enrolled = new ApiError(409, "ALREADY_ENROLLED", "x");
    expect([noClass, hasClass, notCohort, enrolled].map((e) => [isNoOpenClassError(e), isHasOpenClassError(e), isNotCohortError(e), isAlreadyEnrolledError(e)])).toEqual([
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, false],
      [false, false, false, true],
    ]);
    expect(isNoOpenClassError(new Error("COURSE_NO_OPEN_CLASS"))).toBe(false);
    expect(isNoOpenClassError(new ApiError(409, "CLASS_FULL", "x"))).toBe(false);
  });
});

describe("getErrorMessage — mã lỗi hình thức học", () => {
  it("409 COURSE_NO_OPEN_CLASS -> câu theo contract, bất kể message backend", () => {
    expect(getErrorMessage(new ApiError(409, "COURSE_NO_OPEN_CLASS", "no open class"), "x")).toBe(
      "Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng"
    );
    expect(NO_OPEN_CLASS_MESSAGE).toBe("Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng");
  });

  it("COURSE_HAS_OPEN_CLASS, COURSE_NOT_COHORT, ALREADY_ENROLLED có câu tiếng Việt riêng", () => {
    expect(getErrorMessage(new ApiError(409, "COURSE_HAS_OPEN_CLASS", "x"), "x")).toContain("vừa mở lớp");
    expect(getErrorMessage(new ApiError(400, "COURSE_NOT_COHORT", "x"), "x")).toContain("khoá tự học");
    expect(getErrorMessage(new ApiError(409, "ALREADY_ENROLLED", "x"), "x")).toBe("Bạn đã đăng ký khoá học này");
  });
});

describe("noOpenClassCourseId", () => {
  const err = (body?: Record<string, unknown>) => new ApiError(409, "COURSE_NO_OPEN_CLASS", "x", undefined, body);

  it("ưu tiên course_id trong body lỗi", () => {
    expect(noOpenClassCourseId(err({ course_id: "c2" }), [{ course_id: "c1" }, { course_id: "c2" }])).toBe("c2");
  });

  it("body không nói khoá nào: dùng khoá duy nhất của đơn", () => {
    expect(noOpenClassCourseId(err(), [{ course_id: "c1" }])).toBe("c1");
  });

  it("nhiều khoá mà không biết khoá nào: null (không đoán)", () => {
    expect(noOpenClassCourseId(err(), [{ course_id: "c1" }, { course_id: "c2" }])).toBeNull();
    expect(noOpenClassCourseId(err(), [])).toBeNull();
  });
});
