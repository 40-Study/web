import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Đồng giảng viên (không phải host) là người điều hành phòng: thấy và duyệt được "Xin chia sẻ màn hình" của học sinh; học sinh nhận
 * phản hồi từ BẤT KỲ người điều hành nào (VideoTab gắn `senderIdentity`/`senderIsManager` từ participant thật của LiveKit).
 */
const room = vi.hoisted(() => ({
  onEvent: undefined as ((e: unknown) => void) | undefined,
  onParticipants: undefined as ((p: Array<{ identity: string; name: string; isManager?: boolean }>) => void) | undefined,
  stopScreenShare: vi.fn(async (..._args: unknown[]) => undefined),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get: vi.fn(async () => ({ data: { host_id: "teacher1" } })), post: vi.fn() } };
});
vi.mock("@/services/livestream.service", () => ({ livestreamService: { stopScreenShare: (...args: unknown[]) => room.stopScreenShare(...args) } }));
vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => false }));
vi.mock("./tabs/VideoTab", () => ({
  default: ({ onWhiteboardEvent, onParticipantsChange }: { onWhiteboardEvent?: (e: unknown) => void; onParticipantsChange?: typeof room.onParticipants }) => {
    room.onEvent = onWhiteboardEvent;
    room.onParticipants = onParticipantsChange;
    return null;
  },
}));
vi.mock("./tabs/WhiteboardTab", () => ({ default: () => null }));
vi.mock("./recording-controls", () => ({ RecordingControls: () => null }));
vi.mock("./tabs/SandboxTab", () => ({ default: () => null }));
vi.mock("./tabs/ChatTab", () => ({ default: () => null }));
vi.mock("./tabs/ExercisePanel", () => ({ default: () => null }));
vi.mock("./tabs/AssignmentWorkOverlay", () => ({ default: () => null }));
vi.mock("./tabs/SharedBoardPanel", () => ({ default: () => null, StudentMiniBoard: () => null }));
vi.mock("./tabs/HostTools", () => {
  const Null = () => null;
  return {
    TimerModal: Null, MinimizedTimer: Null, RandomPickerModal: Null, HandRaisedNotification: Null, LeaveRequestNotification: Null,
    ShareRequestNotification: ({ name }: { name: string }) => <div data-testid="share-request">{name}</div>,
    ResponseNotification: ({ type, approved }: { type: string; approved: boolean }) => (
      <div data-testid="response">{`${type}:${approved}`}</div>
    ),
  };
});

import RoomClient from "./RoomClient";

function renderRoom(userId: string, canManage: boolean) {
  return render(
    <RoomClient
      sessionId="s1"
      token="t"
      serverUrl="wss://x"
      livekitRoomName="r"
      initialUser={{ id: userId, name: "U" }}
      initialHostId="teacher1"
      initialCanManage={canManage}
    />,
  );
}

const fire = (event: Record<string, unknown>) => act(() => room.onEvent?.(event));

describe("RoomClient — xin chia sẻ màn hình với đồng giảng viên", () => {
  beforeEach(() => {
    room.onEvent = undefined;
    room.onParticipants = undefined;
    room.stopScreenShare.mockClear();
    vi.spyOn(window, "alert").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("đồng giảng viên thấy yêu cầu của học sinh; học sinh thì không", async () => {
    const coTeacher = renderRoom("teacher2", true);
    await waitFor(() => expect(room.onEvent).toBeDefined());
    fire({ type: "share_request", name: "An", senderIdentity: "s1" });
    expect(screen.getByTestId("share-request").textContent).toBe("An");
    coTeacher.unmount();

    renderRoom("s2", false);
    await waitFor(() => expect(room.onEvent).toBeDefined());
    fire({ type: "share_request", name: "An", senderIdentity: "s1" });
    expect(screen.queryByTestId("share-request")).toBeNull();
  });

  it("đồng giảng viên khác đã trả lời đúng yêu cầu này thì thông báo của mình biến mất", async () => {
    renderRoom("teacher2", true);
    await waitFor(() => expect(room.onEvent).toBeDefined());
    fire({ type: "share_request", name: "An", senderIdentity: "s1" });
    expect(screen.getByTestId("share-request")).toBeTruthy();

    fire({ type: "share_response", name: "An", targetIdentity: "s9", approved: true, senderIdentity: "teacher3", senderIsManager: true });
    expect(screen.getByTestId("share-request")).toBeTruthy();

    fire({ type: "share_response", name: "An", targetIdentity: "s1", approved: true, senderIdentity: "teacher3", senderIsManager: true });
    expect(screen.queryByTestId("share-request")).toBeNull();
  });

  it("học sinh nhận phản hồi từ host hoặc đồng giảng viên, bỏ qua người thường và phản hồi dành cho người khác", async () => {
    renderRoom("s1", false);
    await waitFor(() => expect(room.onEvent).toBeDefined());

    fire({ type: "share_response", name: "An", targetIdentity: "s1", approved: true, senderIdentity: "s7", senderIsManager: false });
    expect(screen.queryByTestId("response")).toBeNull();

    fire({ type: "share_response", name: "An", targetIdentity: "s2", approved: true, senderIdentity: "teacher3", senderIsManager: true });
    expect(screen.queryByTestId("response")).toBeNull();

    fire({ type: "share_response", name: "An", targetIdentity: "s1", approved: true, senderIdentity: "teacher3", senderIsManager: true });
    expect(screen.getByTestId("response").textContent).toBe("share:true");
  });

  it("phản hồi từ host vẫn được nhận như trước (không cần cờ manager)", async () => {
    renderRoom("s1", false);
    await waitFor(() => expect(room.onEvent).toBeDefined());
    fire({ type: "share_response", name: "An", targetIdentity: "s1", approved: false, senderIdentity: "teacher1" });
    expect(screen.getByTestId("response").textContent).toBe("share:false");
  });

  describe("học sinh dừng chia sẻ (share_stopped)", () => {
    const participants = (ids: Array<[string, boolean]>) => ids.map(([identity, isManager]) => ({ identity, name: identity, isManager }));

    async function stopAs(userId: string, canManage: boolean, inRoom: Array<[string, boolean]>) {
      renderRoom(userId, canManage);
      await waitFor(() => expect(room.onParticipants).toBeDefined());
      act(() => room.onParticipants?.(participants(inRoom)));
      fire({ type: "share_stopped", senderIdentity: "stu1" });
    }

    it("host có mặt: chỉ host gọi API thu hồi, đồng giảng viên không gọi", async () => {
      await stopAs("teacher2", true, [["teacher1", true], ["teacher2", true], ["stu1", false]]);
      expect(room.stopScreenShare).not.toHaveBeenCalled();
    });

    it("host vắng: đồng giảng viên đứng đầu (identity nhỏ nhất) gọi, người còn lại không", async () => {
      await stopAs("teacher2", true, [["teacher2", true], ["teacher3", true], ["stu1", false]]);
      expect(room.stopScreenShare).toHaveBeenCalledTimes(1);
      expect(room.stopScreenShare).toHaveBeenCalledWith("s1", "stu1");
    });

    it("host vắng: đồng giảng viên không đứng đầu thì không gọi", async () => {
      await stopAs("teacher3", true, [["teacher2", true], ["teacher3", true], ["stu1", false]]);
      expect(room.stopScreenShare).not.toHaveBeenCalled();
    });

    it("host gọi như trước", async () => {
      await stopAs("teacher1", true, [["teacher1", true], ["teacher2", true], ["stu1", false]]);
      expect(room.stopScreenShare).toHaveBeenCalledTimes(1);
    });
  });
});
