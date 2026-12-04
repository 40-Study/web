import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lk = vi.hoisted(() => ({
  local: { identity: "t1", name: "Cô Lan", isMicrophoneEnabled: true },
  remotes: [] as Array<{ identity: string; name: string; isMicrophoneEnabled: boolean }>,
}));

vi.mock("@livekit/components-react", () => ({
  useLocalParticipant: () => ({ localParticipant: lk.local }),
  useParticipants: () => [lk.local, ...lk.remotes],
}));

import { LiveModerationProvider, type LiveModeration } from "./live-moderation-context";
import { RoomParticipantList } from "./room-participant-list";

function renderList(moderation: LiveModeration | null) {
  return render(
    <LiveModerationProvider value={moderation}>
      <RoomParticipantList onClose={vi.fn()} hostId="t1" />
    </LiveModerationProvider>,
  );
}

beforeEach(() => {
  lk.local = { identity: "t1", name: "Cô Lan", isMicrophoneEnabled: true };
  lk.remotes = [
    { identity: "s1", name: "An", isMicrophoneEnabled: true },
    { identity: "s2", name: "Bình", isMicrophoneEnabled: false },
  ];
});

describe("RoomParticipantList — giáo viên tắt mic học sinh", () => {
  it("giáo viên thấy nút tắt mic cho học sinh đang bật mic (không cho chính mình, không cho người đã tắt mic)", () => {
    renderList({ muteParticipant: vi.fn().mockResolvedValue(undefined) });
    expect(screen.getByRole("button", { name: "Tắt mic của An" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tắt mic của Bình" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tắt mic của Cô Lan" })).toBeNull();
  });

  it("bấm tắt mic gọi API với identity của học sinh", async () => {
    const muteParticipant = vi.fn().mockResolvedValue(undefined);
    renderList({ muteParticipant });
    fireEvent.click(screen.getByRole("button", { name: "Tắt mic của An" }));
    await waitFor(() => expect(muteParticipant).toHaveBeenCalledWith("s1"));
  });

  it("tắt mic lỗi thì báo ra", async () => {
    renderList({ muteParticipant: vi.fn().mockRejectedValue(new Error("boom")) });
    fireEvent.click(screen.getByRole("button", { name: "Tắt mic của An" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Không tắt được mic của An");
  });

  it("học sinh (không có quyền kiểm duyệt) không thấy nút tắt mic người khác", () => {
    lk.local = { identity: "s1", name: "An", isMicrophoneEnabled: true };
    lk.remotes = [
      { identity: "t1", name: "Cô Lan", isMicrophoneEnabled: true },
      { identity: "s3", name: "Chi", isMicrophoneEnabled: true },
    ];
    renderList(null);
    expect(screen.queryByRole("button", { name: /Tắt mic của/ })).toBeNull();
  });
});
