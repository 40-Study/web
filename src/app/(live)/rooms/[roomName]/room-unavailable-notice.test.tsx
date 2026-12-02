import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { describeRoomUnavailable } from "./room-unavailable-reason";
import { RoomUnavailableNotice } from "./room-unavailable-notice";

afterEach(() => useAuthStore.setState({ activeRole: null, roles: [] }));

const NOW = new Date("2026-12-02T03:00:00Z");
const show = (input: Parameters<typeof describeRoomUnavailable>[0], hideRecordings = false) => {
  useAuthStore.setState({ activeRole: "STUDENT" });
  return render(<RoomUnavailableNotice roomName="room-1" info={describeRoomUnavailable(input, NOW)} hideRecordings={hideRecordings} />);
};

describe("RoomUnavailableNotice", () => {
  it("buổi chưa bắt đầu: có giờ bắt đầu, nút 'Về lịch học', KHÔNG có link bản ghi", () => {
    show({ session: { status: "scheduled", scheduled_at: "2026-12-02T22:00:00+07:00" } });
    expect(screen.getByText("Buổi học bắt đầu lúc 22:00 hôm nay.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về lịch học" }).getAttribute("href")).toBe("/schedule");
    expect(screen.queryByRole("link", { name: /bản ghi/ })).toBeNull();
    expect(screen.queryByText(/Quay lại danh sách lớp học/)).toBeNull();
  });

  it("buổi đã kết thúc: vẫn có 'Xem bản ghi của buổi học' và về danh sách lớp", () => {
    show({ session: { status: "ended" } });
    expect(screen.getByRole("link", { name: "Xem bản ghi của buổi học" }).getAttribute("href")).toBe("/rooms/room-1/recordings");
    expect(screen.getByRole("link", { name: "Quay lại danh sách lớp học" }).getAttribute("href")).toBe("/my-courses");
  });

  it("chưa đăng nhập: nút Đăng nhập quay lại đúng phòng", () => {
    show({ fetchStatus: 401 });
    expect(screen.getByRole("link", { name: "Đăng nhập" }).getAttribute("href")).toBe("/login?redirect=%2Frooms%2Froom-1");
    expect(screen.queryByRole("link", { name: /bản ghi/ })).toBeNull();
  });

  it("người ngoài lớp / bị mời ra (hideRecordings): không gợi ý bản ghi dù lý do cho phép", () => {
    show({}, true);
    expect(screen.queryByRole("link", { name: /bản ghi/ })).toBeNull();
  });

  it("không đọc được trạng thái: câu chung cũ + link bản ghi như trước", () => {
    show({});
    expect(screen.getByText("Không thể tham gia buổi học trực tiếp này.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem bản ghi của buổi học" })).toBeTruthy();
  });
});
