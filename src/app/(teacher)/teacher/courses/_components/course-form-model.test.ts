import { describe, expect, it } from "vitest";
import type { ApiCourse } from "@/services/course.service";
import {
  DISCOUNT_PRICE_ERROR,
  MAX_COURSE_PRICE,
  PRICE_FORMAT_ERROR,
  PRICE_REQUIRED_ERROR,
  buildCourseUpdatePayload,
  courseToFormData,
  initialCourseFormData,
  toApiLevel,
  validateDiscountPrice,
  validateMinVideoPct,
  validatePrice,
} from "./course-form-model";

const course = (over: Partial<ApiCourse> = {}): ApiCourse =>
  ({
    id: "c1",
    title: "QA-Khoa sua",
    short_description: "QA mo ta ngan",
    description: "QA mo ta dai",
    level: "all_levels",
    language: "vi",
    is_free: false,
    price: "1200000.00",
    objectives: ["Muc tieu 1"],
    ...over,
  }) as unknown as ApiCourse;

describe("course-form-model (D1: trang /edit sửa được thông tin khoá)", () => {
  it("điền sẵn form từ khoá hiện có: giá decimal -> số, all_levels -> all, danh sách rỗng -> 1 ô trống", () => {
    const f = courseToFormData(course({ requirements: [] }));
    expect(f.title).toBe("QA-Khoa sua");
    expect(f.price).toBe("1200000");
    expect(f.level).toBe("all");
    expect(f.objectives).toEqual(["Muc tieu 1"]);
    expect(f.requirements).toEqual([""]);
  });

  it("xoá trắng mô tả thì payload GỬI chuỗi rỗng (không bỏ field), level all -> all_levels", () => {
    const original = course();
    const f = { ...courseToFormData(original), description: "", short_description: "" };
    const { payload, error } = buildCourseUpdatePayload(f, original);
    expect(error).toBeUndefined();
    expect(payload).toHaveProperty("description", "");
    expect(payload).toHaveProperty("short_description", "");
    expect(payload?.level).toBe("all_levels");
    expect(payload?.price).toBe(1200000);
  });

  it("xoá trắng giá khuyến mãi đang có -> payload GỬI discount_price null (backend xoá), không gửi hạn", () => {
    const original = course({ discount_price: "900000", discount_expires_at: "2026-12-01T00:00:00Z" } as Partial<ApiCourse>);
    const f = { ...courseToFormData(original), discount_price: "" };
    const res = buildCourseUpdatePayload(f, original);
    expect(res.error).toBeUndefined();
    expect(res.payload).toHaveProperty("discount_price", null);
    expect(res.payload).not.toHaveProperty("discount_expires_at");
  });

  it("khoá vốn không có khuyến mãi và ô để trống -> không gửi discount_price (giữ nguyên)", () => {
    const original = course();
    const res = buildCourseUpdatePayload({ ...courseToFormData(original), discount_price: "" }, original);
    expect(res.error).toBeUndefined();
    expect(res.payload).not.toHaveProperty("discount_price");
  });

  it("giá khuyến mãi >= giá bán hoặc giá bán trống bị từ chối", () => {
    const original = course();
    expect(buildCourseUpdatePayload({ ...courseToFormData(original), discount_price: "1200000" }, original).error).toBeTruthy();
    expect(buildCourseUpdatePayload({ ...courseToFormData(original), price: "" }, original).error).toBeTruthy();
  });
});

describe("validateDiscountPrice (L1: 0 < giá khuyến mãi < giá bán, khớp DISCOUNT_PRICE_INVALID của backend)", () => {
  const form = (price: string, discount_price: string, is_free = false) => ({ is_free, price, discount_price });

  it("để trống hoặc khoá miễn phí là hợp lệ (không có khuyến mãi)", () => {
    expect(validateDiscountPrice(form("500000", ""))).toBeNull();
    expect(validateDiscountPrice(form("500000", "   "))).toBeNull();
    expect(validateDiscountPrice(form("", "100", true))).toBeNull();
  });

  it("giá khuyến mãi hợp lệ nằm trong (0, giá bán)", () => {
    expect(validateDiscountPrice(form("500000", "499999"))).toBeNull();
    expect(validateDiscountPrice(form("500000", "1"))).toBeNull();
  });

  it.each([
    ["bằng giá bán", "500000"],
    ["lớn hơn giá bán", "600000"],
    ["bằng 0 (xoá thì để trống, không dùng 0)", "0"],
    ["âm", "-5"],
    ["không phải số", "abc"],
  ])("từ chối khi %s", (_name, discount) => {
    expect(validateDiscountPrice(form("500000", discount))).toBe(DISCOUNT_PRICE_ERROR);
  });

  it("từ chối khuyến mãi khi chưa nhập giá bán", () => {
    expect(validateDiscountPrice(form("", "100"))).toBe(DISCOUNT_PRICE_ERROR);
  });

  it("buildCourseUpdatePayload dùng chung luật: khuyến mãi 0 bị từ chối, không biến thành null", () => {
    const original = course();
    const res = buildCourseUpdatePayload({ ...courseToFormData(original), discount_price: "0" }, original);
    expect(res.error).toBe(DISCOUNT_PRICE_ERROR);
  });
});
// QA3 Q3-09 / Q3-23
describe("validatePrice (Q3-09)", () => {
  const form = (over: Partial<Parameters<typeof validatePrice>[0]>) => ({ is_free: false, price: "", ...over });

  it("'Có phí' mà giá trống / 0 / âm / không phải số -> lỗi", () => {
    for (const price of ["", "  ", "0", "-5", "abc"]) {
      expect(validatePrice(form({ price }))).toBe(PRICE_REQUIRED_ERROR);
    }
  });

  it("'Có phí' với giá > 0 -> hợp lệ; Miễn phí luôn hợp lệ dù giá trống", () => {
    expect(validatePrice(form({ price: "250000" }))).toBeNull();
    expect(validatePrice(form({ is_free: true, price: "" }))).toBeNull();
  });
});

// Q7-T02 / Q7-T03 (C13): giá là số VNĐ nguyên trong 0..1.000.000.000.
describe("validatePrice / validateDiscountPrice: VNĐ nguyên, có trần (Q7-T02, Q7-T03)", () => {
  const priceForm = (price: string) => ({ is_free: false, price });
  const saleForm = (price: string, discount_price: string) => ({ is_free: false, price, discount_price });

  it.each(["0.5", "1000.55", "1e3", "99999999999999", String(MAX_COURSE_PRICE + 1)])(
    "giá bán %s bị từ chối với câu giải thích",
    (price) => {
      expect(validatePrice(priceForm(price))).toBe(PRICE_FORMAT_ERROR);
    }
  );

  it("giá bán nguyên đến đúng trần là hợp lệ", () => {
    expect(validatePrice(priceForm("1000"))).toBeNull();
    expect(validatePrice(priceForm(String(MAX_COURSE_PRICE)))).toBeNull();
  });

  it("giá khuyến mãi lẻ hoặc quá trần cũng bị từ chối", () => {
    expect(validateDiscountPrice(saleForm("500000", "1000.5"))).toBe(PRICE_FORMAT_ERROR);
    expect(validateDiscountPrice(saleForm("500000", "1e3"))).toBe(PRICE_FORMAT_ERROR);
    expect(validateDiscountPrice(saleForm(String(MAX_COURSE_PRICE), "1000000001"))).toBe(PRICE_FORMAT_ERROR);
  });

  it("buildCourseUpdatePayload cũng chặn giá lẻ (trang sửa dùng chung luật)", () => {
    const original = course();
    const res = buildCourseUpdatePayload({ ...courseToFormData(original), price: "1000.55" }, original);
    expect(res.error).toBe(PRICE_FORMAT_ERROR);
  });
});

describe("toApiLevel (Q3-23)", () => {
  it("'Tất cả trình độ' (all) gửi all_levels, không bị đổi thành beginner", () => {
    expect(toApiLevel("all")).toBe("all_levels");
    expect(toApiLevel("advanced")).toBe("advanced");
  });
});

describe("course-form-model — hình thức học (contract course-delivery-mode)", () => {
  it("khoá mới mặc định tự học", () => {
    expect(initialCourseFormData.delivery_mode).toBe("self_paced");
  });

  it("điền sẵn form sửa từ delivery_mode của khoá; backend chưa có trường hoặc giá trị lạ -> tự học", () => {
    expect(courseToFormData(course({ delivery_mode: "cohort" })).delivery_mode).toBe("cohort");
    expect(courseToFormData(course({ delivery_mode: "self_paced" })).delivery_mode).toBe("self_paced");
    expect(courseToFormData(course()).delivery_mode).toBe("self_paced");
    expect(courseToFormData(course({ delivery_mode: "hybrid" })).delivery_mode).toBe("self_paced");
  });

  it("payload sửa khoá gửi delivery_mode của form", () => {
    const original = course({ delivery_mode: "self_paced" });
    const res = buildCourseUpdatePayload({ ...courseToFormData(original), delivery_mode: "cohort" }, original);
    expect(res.error).toBeUndefined();
    expect(res.payload?.delivery_mode).toBe("cohort");
  });
});

describe("course-form-model — tag của khoá", () => {
  it("điền sẵn tag_ids từ course.tags; khoá chưa có tag -> []", () => {
    const tags = [{ id: "t1", name: "Git" }, { id: "t2", name: "Tailwind" }];
    expect(courseToFormData(course({ tags })).tag_ids).toEqual(["t1", "t2"]);
    expect(courseToFormData(course()).tag_ids).toEqual([]);
  });

  it("payload sửa luôn gửi tag_ids (kể cả []) để backend thay/gỡ tag", () => {
    const original = course({ tags: [{ id: "t1", name: "Git" }] });
    const kept = buildCourseUpdatePayload(courseToFormData(original), original);
    expect(kept.payload?.tag_ids).toEqual(["t1"]);
    const cleared = buildCourseUpdatePayload({ ...courseToFormData(original), tag_ids: [] }, original);
    expect(cleared.payload).toHaveProperty("tag_ids", []);
  });
});

describe("course-form-model — học tuần tự và % xem video tối thiểu", () => {
  it("điền sẵn từ khoá; khoá cũ thiếu trường -> không tuần tự, 90%", () => {
    const f = courseToFormData(course({ sequential: true, min_video_pct: 75 }));
    expect(f.sequential).toBe(true);
    expect(f.min_video_pct).toBe("75");
    const d = courseToFormData(course());
    expect(d.sequential).toBe(false);
    expect(d.min_video_pct).toBe("90");
  });

  it("payload sửa gửi sequential và min_video_pct dạng số", () => {
    const original = course({ sequential: false, min_video_pct: 90 });
    const res = buildCourseUpdatePayload({ ...courseToFormData(original), sequential: true, min_video_pct: " 60 " }, original);
    expect(res.error).toBeUndefined();
    expect(res.payload).toMatchObject({ sequential: true, min_video_pct: 60 });
  });

  it("min_video_pct ngoài 1..100 hoặc không phải số nguyên bị từ chối trước khi gọi API", () => {
    for (const bad of ["", "0", "101", "-5", "90.5", "1e1", "abc"]) {
      expect(validateMinVideoPct(bad)).toBeTruthy();
      const original = course();
      expect(buildCourseUpdatePayload({ ...courseToFormData(original), min_video_pct: bad }, original).error).toBeTruthy();
    }
    for (const ok of ["1", "90", "100"]) expect(validateMinVideoPct(ok)).toBeNull();
  });
});

