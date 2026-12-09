import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionState, DisconnectReason, Track } from "livekit-client";

type P = { identity: string; name: string; isLocal: boolean };
const lk = vi.hoisted(() => ({
  participants: [] as P[],
  screens: [] as unknown[],
  connection: "connected" as string,
  mobile: false,
}));

vi.mock("@/lib/meet/use-is-mobile", () => ({ useIsMobile: () => lk.mobile }));
vi.mock("@livekit/components-react", () => ({
  RoomAudioRenderer: () => null,
  VideoTrack: () => <video />,
  isTrackReference: (t: { publication?: unknown }) => !!t?.publication,
  useIsMuted: () => true,
  useIsSpeaking: () => false,
  useConnectionState: () => lk.connection,
  useParticipants: () => lk.participants,
  useTracks: () => [
    ...lk.participants.map((participant) => ({ participant, source: "camera" })),
    ...lk.screens,
  ],
}));

import { VideoStage } from "./video-stage";

const people = (n: number): P[] =>
  Array.from({ length: n }, (_, i) => ({ identity: i === 0 ? "me" : `u${i}`, name: i === 0 ? "Tôi" : `Bạn ${i}`, isLocal: i === 0 }));
const screenTrack = () => ({ participant: { identity: "u1", name: "Bạn 1", isLocal: false }, source: Track.Source.ScreenShare, publication: {} });
const layoutOf = () => screen.getByTestId("video-stage").getAttribute("data-layout");

beforeEach(() => {
  lk.participants = people(1);
  lk.screens = [];
  lk.connection = ConnectionState.Connected;
  lk.mobile = false;
});

describe("VideoStage: bố cục theo số người", () => {
  it("1 người: một thẻ ở giữa", () => {
    render(<VideoStage isHost hostId="me" />);
    expect(layoutOf()).toBe("single");
    expect(screen.getAllByTestId("participant-card")).toHaveLength(1);
    expect(document.querySelector(".rl-center")).toBeTruthy();
  });

  it.each([
    [2, 2],
    [6, 3],
    [8, 3],
    [10, 4],
  ])("%i người: lưới %i cột, đủ %i thẻ", (n, cols) => {
    lk.participants = people(n);
    render(<VideoStage isHost hostId="me" />);
    expect(layoutOf()).toBe("grid");
    expect(screen.getAllByTestId("participant-card")).toHaveLength(n);
    expect((document.querySelector(".rl-grid") as HTMLElement).style.getPropertyValue("--rl-cols")).toBe(String(cols));
  });

  it("mobile: 6 người chỉ chia 2 cột và cuộn dọc", () => {
    lk.mobile = true;
    lk.participants = people(6);
    render(<VideoStage isHost hostId="me" />);
    const grid = document.querySelector(".rl-grid") as HTMLElement;
    expect(grid.style.getPropertyValue("--rl-cols")).toBe("2");
    expect(grid.getAttribute("data-scroll")).toBe("true");
  });

  it("có chia sẻ màn hình: màn hình là nội dung chính, người tham gia thành dải gọn", () => {
    lk.participants = people(4);
    lk.screens = [screenTrack()];
    render(<VideoStage hostId="u1" />);
    expect(layoutOf()).toBe("screen");
    expect(screen.getByTestId("screen-share-main").textContent).toContain("Màn hình của Bạn 1");
    expect(screen.getByTestId("participant-strip").querySelectorAll("[data-testid='participant-card']")).toHaveLength(4);
  });

  it("giáo viên xếp trước, rồi tới chính mình", () => {
    lk.participants = [
      { identity: "me", name: "Học sinh", isLocal: true },
      { identity: "x", name: "Khác", isLocal: false },
      { identity: "t1", name: "Cô Lan", isLocal: false },
    ];
    render(<VideoStage hostId="t1" />);
    const names = screen.getAllByTestId("participant-card").map((c) => c.querySelector(".rl-card__name")?.textContent);
    expect(names).toEqual(["Cô Lan", "Học sinh (Bạn)", "Khác"]);
  });
});

describe("VideoStage: nhiều người cùng chia sẻ màn hình", () => {
  const shareOf = (identity: string, name: string, isLocal = false) => ({
    participant: { identity, name, isLocal },
    source: Track.Source.ScreenShare,
    publication: {},
  });
  const mainText = () => screen.getByTestId("screen-share-main").textContent;

  beforeEach(() => {
    lk.participants = [
      { identity: "t1", name: "Cô Lan", isLocal: false },
      { identity: "u1", name: "Bạn 1", isLocal: false },
      { identity: "me", name: "Tôi", isLocal: true },
    ];
  });

  it("mặc định ưu tiên màn hình giáo viên dù track của học sinh đứng trước, và báo còn màn hình khác", () => {
    lk.screens = [shareOf("u1", "Bạn 1"), shareOf("t1", "Cô Lan")];
    render(<VideoStage hostId="t1" />);
    expect(mainText()).toContain("Màn hình của Cô Lan");
    const group = screen.getByRole("group", { name: "Có 2 màn hình đang chia sẻ" });
    expect(group.querySelectorAll("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Xem màn hình của Cô Lan" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("người xem chuyển sang màn hình học sinh; màn hình đó dừng thì quay về mặc định", () => {
    lk.screens = [shareOf("t1", "Cô Lan"), shareOf("u1", "Bạn 1")];
    const { rerender } = render(<VideoStage hostId="t1" />);
    fireEvent.click(screen.getByRole("button", { name: "Xem màn hình của Bạn 1" }));
    expect(mainText()).toContain("Màn hình của Bạn 1");

    lk.screens = [shareOf("t1", "Cô Lan")];
    rerender(<VideoStage hostId="t1" />);
    expect(mainText()).toContain("Màn hình của Cô Lan");
    expect(screen.queryByTestId("screen-share-switcher")).toBeNull();
  });

  it("một màn hình duy nhất: không hiện bộ chọn, học sinh xem không có nút dừng", () => {
    lk.screens = [shareOf("u1", "Bạn 1")];
    render(<VideoStage hostId="t1" onStopStudentScreenShare={vi.fn()} />);
    expect(screen.queryByTestId("screen-share-switcher")).toBeNull();
  });

  it("người điều hành thấy nút dừng chia sẻ của học sinh và bấm thì gọi dừng đúng người", async () => {
    lk.screens = [shareOf("u1", "Bạn 1")];
    const onStop = vi.fn().mockResolvedValue(undefined);
    render(<VideoStage isHost hostId="t1" canManage onStopStudentScreenShare={onStop} />);
    fireEvent.click(screen.getByRole("button", { name: "Dừng chia sẻ màn hình của Bạn 1" }));
    await waitFor(() => expect(onStop).toHaveBeenCalledWith("u1"));
  });

  it("không có nút dừng trên màn hình của chính giáo viên hay người điều hành", () => {
    lk.screens = [shareOf("t1", "Cô Lan")];
    render(<VideoStage hostId="t1" canManage onStopStudentScreenShare={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Dừng chia sẻ màn hình của/ })).toBeNull();
  });

  it("người điều hành không thấy nút dừng ở màn hình của chính mình", () => {
    lk.screens = [shareOf("me", "Tôi", true)];
    render(<VideoStage isHost hostId="me" canManage onStopStudentScreenShare={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Dừng chia sẻ màn hình của/ })).toBeNull();
  });
});

describe("VideoStage: trạng thái chờ trung thực", () => {
  it("học sinh vào trước giáo viên: báo đang chờ giáo viên", () => {
    render(<VideoStage isHost={false} hostId="t1" />);
    expect(screen.getByTestId("waiting-state").textContent).toContain("Đang chờ giáo viên vào phòng");
  });

  it("giáo viên một mình: báo chưa có học sinh", () => {
    render(<VideoStage isHost hostId="me" />);
    expect(screen.getByTestId("waiting-state").textContent).toContain("Chưa có học sinh nào");
  });

  it("chưa kết nối xong thì chưa kết luận 'chưa có ai'", () => {
    lk.connection = ConnectionState.Connecting;
    render(<VideoStage isHost={false} hostId="t1" />);
    expect(screen.queryByTestId("waiting-state")).toBeNull();
  });

  it("đã có giáo viên thì không báo chờ", () => {
    lk.participants = [
      { identity: "me", name: "HS", isLocal: true },
      { identity: "t1", name: "Cô", isLocal: false },
    ];
    render(<VideoStage isHost={false} hostId="t1" />);
    expect(screen.queryByTestId("waiting-state")).toBeNull();
  });
});

describe("VideoStage: kết nối và hình thu nhỏ", () => {
  it("mất kết nối sau khi đã vào phòng: hiện banner có nút vào lại", () => {
    const { rerender } = render(<VideoStage isHost hostId="me" />);
    expect(screen.queryByRole("alert")).toBeNull();
    lk.connection = ConnectionState.Disconnected;
    rerender(<VideoStage isHost hostId="me" />);
    expect(screen.getByRole("alert").textContent).toContain("Mất kết nối với phòng học");
    expect(screen.getByRole("button", { name: "Vào lại phòng" })).toBeTruthy();
  });

  it("phòng bị xoá (buổi học kết thúc): không mời vào lại, báo buổi học đã kết thúc", () => {
    const { rerender } = render(<VideoStage isHost hostId="me" />);
    lk.connection = ConnectionState.Disconnected;
    rerender(<VideoStage isHost hostId="me" disconnectReason={DisconnectReason.ROOM_DELETED} />);
    expect(screen.queryByRole("button", { name: "Vào lại phòng" })).toBeNull();
    expect(screen.getByText("Buổi học đã kết thúc.")).toBeTruthy();
  });

  it("rớt mạng (lý do khác): vẫn hiện nút vào lại", () => {
    const { rerender } = render(<VideoStage isHost hostId="me" />);
    lk.connection = ConnectionState.Disconnected;
    rerender(<VideoStage isHost hostId="me" disconnectReason={DisconnectReason.SIGNAL_CLOSE} />);
    expect(screen.getByRole("button", { name: "Vào lại phòng" })).toBeTruthy();
  });

  it("chưa từng kết nối thì không hiện banner mất kết nối", () => {
    lk.connection = ConnectionState.Disconnected;
    render(<VideoStage isHost hostId="me" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("pip: chỉ một thẻ nhỏ, không có thông báo chờ", () => {
    lk.participants = people(3);
    render(<VideoStage pip hostId="me" />);
    expect(layoutOf()).toBe("pip");
    expect(screen.getAllByTestId("participant-card")).toHaveLength(1);
    expect(screen.queryByTestId("waiting-state")).toBeNull();
  });

  it("giơ tay hiện huy hiệu", () => {
    render(<VideoStage handRaised hostId="me" isHost />);
    expect(screen.getByText("Bạn đang giơ tay")).toBeTruthy();
  });
});
