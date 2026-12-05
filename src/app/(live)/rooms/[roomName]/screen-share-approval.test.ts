import { LocalParticipant, ParticipantEvent, Track } from "livekit-client";
import { describe, expect, it, vi } from "vitest";

vi.mock("@livekit/components-react", () => ({ useLocalParticipant: () => ({}), useParticipants: () => [] }));

import { canPublishSource, isFromRoomManager, isShareResponseForMe } from "./screen-share-approval";
import { waitForScreenSharePermission } from "./use-room-screen-share";

const CAMERA = 1;
const MICROPHONE = 2;
const SCREEN_SHARE = 3;

describe("canPublishSource", () => {
  it("không có quyền publish hoặc chưa biết quyền thì không nguồn nào", () => {
    expect(canPublishSource(undefined, Track.Source.ScreenShare)).toBe(false);
    expect(canPublishSource({ canPublish: false, canPublishSources: [SCREEN_SHARE] }, Track.Source.ScreenShare)).toBe(false);
  });

  it("có quyền mà danh sách nguồn rỗng là mọi nguồn (giáo viên)", () => {
    expect(canPublishSource({ canPublish: true, canPublishSources: [] }, Track.Source.ScreenShare)).toBe(true);
  });

  it("học sinh có micro + camera nhưng chưa có màn hình cho tới khi được duyệt", () => {
    const student = { canPublish: true, canPublishSources: [MICROPHONE, CAMERA] };
    expect(canPublishSource(student, Track.Source.Microphone)).toBe(true);
    expect(canPublishSource(student, Track.Source.ScreenShare)).toBe(false);
    expect(canPublishSource({ ...student, canPublishSources: [MICROPHONE, CAMERA, SCREEN_SHARE] }, Track.Source.ScreenShare)).toBe(true);
  });
});

describe("isShareResponseForMe", () => {
  it("khớp theo danh tính: hai học sinh trùng tên chỉ người được duyệt nhận", () => {
    const event = { targetIdentity: "u-1", name: "Nguyễn An" };
    expect(isShareResponseForMe(event, { id: "u-1", name: "Nguyễn An" })).toBe(true);
    expect(isShareResponseForMe(event, { id: "u-2", name: "Nguyễn An" })).toBe(false);
    expect(isShareResponseForMe(event, { id: null, name: "Nguyễn An" })).toBe(false);
  });

  it("gói cũ không có targetIdentity thì khớp theo tên như trước", () => {
    expect(isShareResponseForMe({ name: "An" }, { id: "u-1", name: "An" })).toBe(true);
    expect(isShareResponseForMe({ name: "An" }, { id: "u-1", name: "Bình" })).toBe(false);
  });
});

describe("waitForScreenSharePermission", () => {
  function participantWith(permissions: { canPublish: boolean; canPublishSources: number[] }) {
    const p = Object.create(LocalParticipant.prototype) as LocalParticipant;
    Object.defineProperty(p, "permissions", { value: permissions, writable: true, configurable: true });
    return p;
  }

  it("học sinh đã có canPublish (micro/camera) vẫn phải đợi nguồn màn hình được cấp", async () => {
    const p = participantWith({ canPublish: true, canPublishSources: [MICROPHONE, CAMERA] });
    let settled: boolean | undefined;
    const waiting = waitForScreenSharePermission(p, 1000).then((v) => (settled = v));
    await Promise.resolve();
    expect(settled).toBeUndefined();

    Object.defineProperty(p, "permissions", { value: { canPublish: true, canPublishSources: [MICROPHONE, CAMERA, SCREEN_SHARE] } });
    p.emit(ParticipantEvent.ParticipantPermissionsChanged, undefined);
    await waiting;
    expect(settled).toBe(true);
  });

  it("hết thời gian mà chưa có nguồn màn hình thì trả false", async () => {
    vi.useFakeTimers();
    try {
      const p = participantWith({ canPublish: true, canPublishSources: [MICROPHONE, CAMERA] });
      const waiting = waitForScreenSharePermission(p, 500);
      await vi.advanceTimersByTimeAsync(600);
      await expect(waiting).resolves.toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("isFromRoomManager", () => {
  it("host (khớp hostId) hoặc người mang cờ manager đều là người điều hành", () => {
    expect(isFromRoomManager({ senderIdentity: "teacher1" }, "teacher1")).toBe(true);
    expect(isFromRoomManager({ senderIdentity: "teacher2", senderIsManager: true }, "teacher1")).toBe(true);
    expect(isFromRoomManager({ senderIdentity: "teacher2", senderIsManager: true }, null)).toBe(true);
  });

  it("người thường, hostId chưa biết, cờ không phải true thì không", () => {
    expect(isFromRoomManager({ senderIdentity: "s1" }, "teacher1")).toBe(false);
    expect(isFromRoomManager({ senderIdentity: "teacher1" }, null)).toBe(false);
    expect(isFromRoomManager({ senderIdentity: undefined }, undefined)).toBe(false);
    expect(isFromRoomManager({ senderIdentity: "s1", senderIsManager: "true" }, "teacher1")).toBe(false);
  });
});
