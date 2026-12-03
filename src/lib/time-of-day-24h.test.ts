import { describe, expect, it } from "vitest";
import {
  completeTimeDraft,
  isValidTime24h,
  maskTimeDraft,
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

describe("maskTimeDraft", () => {
  it("tự chèn ':' sau 2 số và giữ tối đa 4 số", () => {
    expect(maskTimeDraft("1150")).toBe("11:50");
    expect(maskTimeDraft("11:5")).toBe("11:5");
    expect(maskTimeDraft("11")).toBe("11");
    expect(maskTimeDraft("115099")).toBe("11:50");
  });
  it("thêm số 0 đầu khi số đầu là 3-9 và khi dán giờ 1 số có dấu phân cách", () => {
    expect(maskTimeDraft("9")).toBe("09");
    expect(maskTimeDraft("930")).toBe("09:30");
    expect(maskTimeDraft("9:30")).toBe("09:30");
    expect(maskTimeDraft("9h30")).toBe("09:30");
    expect(maskTimeDraft("abc")).toBe("");
  });
});

describe("completeTimeDraft", () => {
  it("hoàn thiện bản nháp ngắn", () => {
    expect(completeTimeDraft("9")).toBe("09:00");
    expect(completeTimeDraft("11")).toBe("11:00");
    expect(completeTimeDraft("11:5")).toBe("11:05");
    expect(completeTimeDraft("11:50")).toBe("11:50");
  });
  it("null khi trống hoặc không hợp lệ", () => {
    expect(completeTimeDraft("")).toBeNull();
    expect(completeTimeDraft("25")).toBeNull();
    expect(completeTimeDraft("11:75")).toBeNull();
  });
});

describe("timeOrderMessage", () => {
  it("nêu cả hai giờ và nói rõ tính theo 24 giờ", () => {
    expect(timeOrderMessage("11:50", "00:50")).toBe("Giờ kết thúc 00:50 phải sau giờ bắt đầu 11:50 (tính theo 24 giờ)");
  });
});
