import { describe, expect, it } from "vitest";
import { describeRoomUnavailable } from "./room-unavailable-reason";

// 10:00 giờ VN thứ Tư 02/12/2026.
const NOW = new Date("2026-12-02T03:00:00Z");

describe("describeRoomUnavailable", () => {
  it("chưa bắt đầu: nói giờ bắt đầu (hôm nay / ngày mai / ngày khác), không gợi ý bản ghi, về lịch học", () => {
    const today = describeRoomUnavailable({ session: { status: "scheduled", scheduled_at: "2026-12-02T22:00:00+07:00" } }, NOW);
    expect(today.heading).toBe("Buổi học chưa bắt đầu.");
    expect(today.detail).toBe("Buổi học bắt đầu lúc 22:00 hôm nay.");
    expect(today.showRecordings).toBe(false);
    expect(today.backTo).toBe("schedule");

    expect(describeRoomUnavailable({ session: { status: "scheduled", scheduled_at: "2026-12-03T08:00:00+07:00" } }, NOW).detail).toBe(
      "Buổi học bắt đầu lúc 08:00 ngày mai.",
    );
    expect(describeRoomUnavailable({ session: { status: "scheduled", scheduled_at: "2026-12-04T20:30:00+07:00" } }, NOW).detail).toBe(
      "Buổi học bắt đầu lúc 20:30 T6 04/12.",
    );
  });

  it("đã quá giờ bắt đầu mà giảng viên chưa mở lớp: không nói 'bắt đầu lúc …', báo chờ thử lại", () => {
    const due = describeRoomUnavailable({ session: { status: "scheduled", scheduled_at: "2026-12-02T09:00:00+07:00" } }, NOW);
    expect(due.detail).toBe("Đã đến giờ học nhưng giảng viên chưa mở lớp. Hãy thử lại sau ít phút.");
    expect(due.showRecordings).toBe(false);
  });

  it("chưa bắt đầu mà không có giờ: câu dự phòng, vẫn không gợi ý bản ghi", () => {
    const info = describeRoomUnavailable({ session: { status: "scheduled" } }, NOW);
    expect(info.detail).toBe("Quay lại khi giảng viên mở lớp.");
    expect(info.showRecordings).toBe(false);
  });

  it("đã kết thúc: giữ link bản ghi; đã huỷ: không có bản ghi, về lịch học", () => {
    const ended = describeRoomUnavailable({ session: { status: "ended" } }, NOW);
    expect(ended.heading).toBe("Buổi học đã kết thúc.");
    expect(ended.showRecordings).toBe(true);
    expect(ended.backTo).toBe("courses");

    const cancelled = describeRoomUnavailable({ session: { status: "cancelled" } }, NOW);
    expect(cancelled.heading).toBe("Buổi học đã bị huỷ.");
    expect(cancelled.showRecordings).toBe(false);
    expect(cancelled.backTo).toBe("schedule");
  });

  it("chưa đăng nhập (401): thông điệp riêng + nút đăng nhập; không tìm thấy (404): thông điệp riêng", () => {
    const anon = describeRoomUnavailable({ fetchStatus: 401 }, NOW);
    expect(anon.heading).toBe("Bạn cần đăng nhập để vào buổi học.");
    expect(anon.showLogin).toBe(true);
    expect(anon.showRecordings).toBe(false);

    const missing = describeRoomUnavailable({ fetchStatus: 404 }, NOW);
    expect(missing.heading).toBe("Không tìm thấy buổi học.");
    expect(missing.showLogin).toBe(false);
  });

  it("buổi đang live mà vẫn không vào được: không đổ lỗi 'chưa bắt đầu/đã kết thúc'", () => {
    const live = describeRoomUnavailable({ session: { status: "live" } }, NOW);
    expect(live.heading).toBe("Chưa vào được buổi học lúc này.");
    expect(live.detail).not.toMatch(/chưa bắt đầu|đã kết thúc/);
  });

  it("phòng đầy (409 SESSION_FULL): thông điệp riêng, không nói chưa bắt đầu/đã kết thúc, không gợi ý bản ghi", () => {
    const full = describeRoomUnavailable({ joinConflictCode: "SESSION_FULL" }, NOW);
    expect(full.heading).toBe("Phòng học đã đầy.");
    expect(full.detail).not.toMatch(/chưa bắt đầu|đã kết thúc/);
    expect(full.showRecordings).toBe(false);
  });

  it("không đọc được gì (lỗi mạng / 5xx): giữ câu chung cũ", () => {
    expect(describeRoomUnavailable({}, NOW).heading).toBe("Không thể tham gia buổi học trực tiếp này.");
    expect(describeRoomUnavailable({ fetchStatus: 500 }, NOW).detail).toBe("Buổi học có thể chưa bắt đầu, đã kết thúc, hoặc bạn chưa đăng nhập.");
  });
});
