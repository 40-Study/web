import { describe, expect, it } from "vitest";
import { ConnectionState } from "livekit-client";
import {
  avatarColorClass,
  describeConnectionState,
  formatElapsed,
  resolveElapsedAnchor,
  resolveGridColumns,
  resolveParticipantDisplay,
  resolveStageLayout,
  resolveWaitingState,
} from "./room-layout-rules";

describe("resolveStageLayout", () => {
  const desktop = { hasScreenShare: false, isMobile: false };

  it("không có ai: trạng thái rỗng", () => {
    expect(resolveStageLayout({ ...desktop, participantCount: 0 }).mode).toBe("empty");
  });

  it("1 người: một thẻ ở giữa, avatar lớn", () => {
    expect(resolveStageLayout({ ...desktop, participantCount: 1 })).toMatchObject({ mode: "single", columns: 1, avatarSize: "lg" });
  });

  it.each([
    [2, 2],
    [4, 2],
    [6, 3],
    [9, 3],
    [10, 4],
  ])("%i người trên desktop chia %i cột", (count, columns) => {
    expect(resolveStageLayout({ ...desktop, participantCount: count })).toMatchObject({ mode: "grid", columns });
  });

  it("nhiều hơn 6 người vẫn là lưới, chỉ cuộn khi quá 12", () => {
    expect(resolveStageLayout({ ...desktop, participantCount: 8 })).toMatchObject({ mode: "grid", scrolls: false, avatarSize: "md" });
    expect(resolveStageLayout({ ...desktop, participantCount: 13 }).scrolls).toBe(true);
  });

  it("mobile: 2 người xếp 1 cột, từ 3 người 2 cột và cuộn khi quá 4", () => {
    const mobile = { hasScreenShare: false, isMobile: true };
    expect(resolveGridColumns(2, true)).toBe(1);
    expect(resolveStageLayout({ ...mobile, participantCount: 3 })).toMatchObject({ columns: 2, scrolls: false });
    expect(resolveStageLayout({ ...mobile, participantCount: 6 })).toMatchObject({ columns: 2, scrolls: true });
  });

  it("có chia sẻ màn hình: màn hình là nội dung chính, dải người tham gia gọn", () => {
    expect(resolveStageLayout({ participantCount: 6, hasScreenShare: true, isMobile: false })).toMatchObject({ mode: "screen", avatarSize: "sm" });
  });
});

describe("describeConnectionState", () => {
  it("đặt tên tiếng Việt rõ cho từng trạng thái", () => {
    expect(describeConnectionState(ConnectionState.Connected)).toEqual({ label: "Đã kết nối", tone: "ok" });
    expect(describeConnectionState(ConnectionState.Connecting).tone).toBe("pending");
    expect(describeConnectionState(ConnectionState.Reconnecting).label).toContain("kết nối lại");
    expect(describeConnectionState(ConnectionState.SignalReconnecting).tone).toBe("warn");
    expect(describeConnectionState(ConnectionState.Disconnected)).toEqual({ label: "Đã ngắt kết nối", tone: "bad" });
  });
});

describe("formatElapsed", () => {
  it("định dạng phút:giây và giờ:phút:giây", () => {
    expect(formatElapsed(0)).toBe("00:00");
    expect(formatElapsed(754_000)).toBe("12:34");
    expect(formatElapsed(3_723_000)).toBe("1:02:03");
  });

  it("giá trị âm hoặc không hợp lệ coi là 0", () => {
    expect(formatElapsed(-5)).toBe("00:00");
    expect(formatElapsed(Number.NaN)).toBe("00:00");
  });
});

describe("resolveElapsedAnchor", () => {
  it("dùng giờ bắt đầu thật khi hợp lệ, không thì lúc vào phòng", () => {
    const joined = 1_000_000;
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(resolveElapsedAnchor(past, joined)).toBe(Date.parse(past));
    expect(resolveElapsedAnchor(undefined, joined)).toBe(joined);
    expect(resolveElapsedAnchor("không phải ngày", joined)).toBe(joined);
    expect(resolveElapsedAnchor(new Date(Date.now() + 3_600_000).toISOString(), joined)).toBe(joined);
  });
});

describe("resolveWaitingState", () => {
  it("học sinh vào trước giáo viên: nói rõ đang chờ giáo viên", () => {
    const s = resolveWaitingState({ isHost: false, hostInRoom: false, remoteCount: 0, hasScreenShare: false });
    expect(s?.title).toMatch(/chờ giáo viên/i);
  });

  it("giáo viên đang một mình: chưa có học sinh", () => {
    const s = resolveWaitingState({ isHost: true, hostInRoom: true, remoteCount: 0, hasScreenShare: false });
    expect(s?.title).toMatch(/chưa có học sinh/i);
  });

  it("đã có giáo viên hoặc có chia sẻ màn hình thì không báo chờ", () => {
    expect(resolveWaitingState({ isHost: false, hostInRoom: true, remoteCount: 1, hasScreenShare: false })).toBeNull();
    expect(resolveWaitingState({ isHost: false, hostInRoom: false, remoteCount: 0, hasScreenShare: true })).toBeNull();
    expect(resolveWaitingState({ isHost: true, hostInRoom: true, remoteCount: 2, hasScreenShare: false })).toBeNull();
  });
});

describe("participant display", () => {
  it("gắn vai trò theo hostId và thêm (Bạn) cho người dùng hiện tại", () => {
    expect(resolveParticipantDisplay({ name: "Cô Lan", identity: "t1", hostId: "t1", isLocal: true })).toEqual({
      name: "Cô Lan (Bạn)",
      role: "teacher",
      roleLabel: "Giáo viên",
    });
    expect(resolveParticipantDisplay({ name: " ", identity: "s1", hostId: "t1" })).toMatchObject({ name: "s1", role: "student" });
    expect(resolveParticipantDisplay({}).name).toBe("Người tham gia");
  });

  it("màu avatar ổn định theo identity", () => {
    expect(avatarColorClass("abc")).toBe(avatarColorClass("abc"));
    expect(avatarColorClass("abc")).toMatch(/^bg-/);
  });
});
