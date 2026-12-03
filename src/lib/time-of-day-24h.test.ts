import { describe, expect, it } from "vitest";
import {
  isValidTime24h,
  maskTimeDraft,
  parsePastedTime,
  sanitizeAfterDeletion,
  timeOrderMessage,
  timeToMinutes,
} from "./time-of-day-24h";

describe("isValidTime24h / timeToMinutes", () => {
  it("chấp nhận 00:00–23:59, từ chối giờ 12 giờ hoặc ngoài khoảng", () => {
    for (const ok of ["00:00", "00:50", "12:50", "23:59"]) expect(isValidTime24h(ok)).toBe(true);
    for (const bad of ["", "24:00", "12:60", "9:30", "12:50 CH", "1250"]) expect(isValidTime24h(bad)).toBe(false);
    expect(timeToMinutes("11:50")).toBe(710);
    expect(timeToMinutes("25:00")).toBeNull();
  });
});

describe("maskTimeDraft (gõ thêm ký tự)", () => {
  it("tự chèn ':' sau 2 số và giữ tối đa 4 số", () => {
    expect(maskTimeDraft("1150")).toBe("11:50");
    expect(maskTimeDraft("11:5")).toBe("11:5");
    expect(maskTimeDraft("11")).toBe("11");
    expect(maskTimeDraft("115099")).toBe("11:50");
    expect(maskTimeDraft("abc")).toBe("");
  });
  it("thêm số 0 đầu khi số đầu là 3-9", () => {
    expect(maskTimeDraft("9")).toBe("09");
    expect(maskTimeDraft("930")).toBe("09:30");
  });
  it("không thêm số 0 khi số đầu là 0-2 (1 giữ là 1, không thành 01)", () => {
    expect(maskTimeDraft("1")).toBe("1");
  });
});

describe("sanitizeAfterDeletion", () => {
  it("xoá số '1' đầu của 11:50 ra '1:50', không tự thành 01:50", () => {
    expect(sanitizeAfterDeletion("1:50")).toBe("1:50");
    expect(isValidTime24h(sanitizeAfterDeletion("1:50"))).toBe(false);
  });
  it("chỉ lọc ký tự lạ", () => {
    expect(sanitizeAfterDeletion("11:5x")).toBe("11:5");
  });
});

describe("parsePastedTime", () => {
  it("giờ 24 giờ: đủ hoặc 1 số giờ", () => {
    expect(parsePastedTime("11:50")).toBe("11:50");
    expect(parsePastedTime(" 9:30 ")).toBe("09:30");
    expect(parsePastedTime("9h30")).toBe("09:30");
    expect(parsePastedTime("1150")).toBe("11:50");
    expect(parsePastedTime("11:5")).toBe("11:5");
  });
  it("giờ 12 giờ SA/CH/AM/PM được đổi sang 24 giờ", () => {
    expect(parsePastedTime("12:50 SA")).toBe("00:50");
    expect(parsePastedTime("12:50 CH")).toBe("12:50");
    expect(parsePastedTime("1:30 CH")).toBe("13:30");
    expect(parsePastedTime("11:50 AM")).toBe("11:50");
    expect(parsePastedTime("11:50 pm")).toBe("23:50");
    expect(parsePastedTime("9 SA")).toBe("09:00");
  });
  it("từ chối văn bản lạ hoặc giờ 12 giờ ngoài 1-12", () => {
    expect(parsePastedTime("13:30 CH")).toBeNull();
    expect(parsePastedTime("0:30 SA")).toBeNull();
    expect(parsePastedTime("sáng nay")).toBeNull();
    expect(parsePastedTime("")).toBeNull();
    expect(parsePastedTime("12345")).toBeNull();
  });
});

describe("timeOrderMessage", () => {
  it("nêu cả hai giờ và nói rõ tính theo 24 giờ", () => {
    expect(timeOrderMessage("11:50", "00:50")).toBe("Giờ kết thúc 00:50 phải sau giờ bắt đầu 11:50 (tính theo 24 giờ)");
  });
});
