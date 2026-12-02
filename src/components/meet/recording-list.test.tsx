import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@/lib/errors";
import { describe, expect, it, vi } from "vitest";
import { RecordingList, sortRecordingParts } from "./recording-list";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const rec = (id: string, startedAt: string, duration: number): LivestreamRecording =>
  ({
    id,
    session_id: "s1",
    status: "completed",
    started_at: startedAt,
    ended_at: null,
    duration_seconds: duration,
    playback_url: `https://minio.local/${id}.mp4`,
  }) as unknown as LivestreamRecording;

const query = (data: LivestreamRecording[]) => ({ data, isLoading: false, isError: false, error: null, refetch: vi.fn(() => Promise.resolve({} as never)) });

describe("RecordingList: nhiều đoạn của một buổi", () => {
  it("xếp theo thời gian (cũ trước) và đánh nhãn Phần 1/2, Phần 2/2, dù backend trả mới nhất trước", () => {
    // 09/10/2026 09:00 VN và 08:55 VN, backend trả 09:00 trước.
    render(<RecordingList query={query([rec("late", "2026-10-09T02:00:00Z", 1962), rec("early", "2026-10-09T01:55:00Z", 312)])} />);
    const items = screen.getAllByTestId("recording-item");
    expect(within(items[0]).getByTestId("recording-part").textContent).toBe("Phần 1/2 · ");
    expect(items[0].textContent).toContain("08:55");
    expect(items[0].textContent).toContain("5 phút 12 giây");
    expect(within(items[1]).getByTestId("recording-part").textContent).toBe("Phần 2/2 · ");
    expect(items[1].textContent).toContain("09:00");
  });

  it("buổi chỉ có một đoạn: không có nhãn phần", () => {
    render(<RecordingList query={query([rec("only", "2026-10-09T01:55:00Z", 312)])} />);
    expect(screen.queryByTestId("recording-part")).toBeNull();
  });

  it("sắp xếp ổn định, đoạn thiếu giờ bắt đầu xuống cuối", () => {
    const sorted = sortRecordingParts([
      { id: "x", started_at: null },
      { id: "b", started_at: "2026-10-09T02:00:00Z" },
      { id: "y", started_at: "" },
      { id: "a", started_at: "2026-10-09T01:00:00Z" },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["a", "b", "x", "y"]);
  });

  it("số phần GV nhập quyết định thứ tự trước giờ bắt đầu; bản không có số phần xuống sau", () => {
    const sorted = sortRecordingParts([
      { id: "noPart", started_at: "2026-10-09T00:00:00Z", part: null },
      { id: "p2", started_at: "2026-10-09T01:00:00Z", part: 2 },
      { id: "p1", started_at: "2026-10-09T03:00:00Z", part: 1 },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["p1", "p2", "noPart"]);
  });
});

describe("RecordingList: phát video", () => {
  it("nút phát ghi số phần, aria-expanded/aria-controls trỏ tới video có tên", () => {
    render(<RecordingList query={query([rec("b", "2026-10-09T02:00:00Z", 1962), rec("a", "2026-10-09T01:55:00Z", 312)])} />);
    const btn = screen.getByRole("button", { name: "Xem lại phần 1/2" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    const hide = screen.getByRole("button", { name: "Ẩn video phần 1/2" });
    expect(hide.getAttribute("aria-expanded")).toBe("true");
    const video = document.getElementById(hide.getAttribute("aria-controls") as string);
    expect(video?.tagName).toBe("VIDEO");
    expect(video?.getAttribute("aria-label")).toBe("Video phần 1/2, bắt đầu 09/10/2026 08:55");
  });

  it("video lỗi: tự tải lại URL đúng một lần, lỗi lần hai thì báo và chờ người xem bấm Thử lại", async () => {
    const q = query([rec("a", "2026-10-09T01:55:00Z", 312)]);
    render(<RecordingList query={q} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại bản ghi" }));
    fireEvent.error(document.querySelector("video") as HTMLVideoElement);
    expect(q.refetch).toHaveBeenCalledTimes(1);
    fireEvent.error(document.querySelector("video") as HTMLVideoElement);
    expect(q.refetch).toHaveBeenCalledTimes(1);
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Không phát được bản ghi này.");
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    await waitFor(() => expect(q.refetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(document.querySelector("video")).not.toBeNull());
  });

  it("403: câu riêng, không có nút Thử lại", () => {
    const q = { data: undefined, isLoading: false, isError: true, error: new ApiError(403, "FORBIDDEN", "x"), refetch: vi.fn() };
    render(<RecordingList query={q} forbiddenMessage="Con không còn trong lớp của buổi này." />);
    expect(screen.getByRole("alert").textContent).toBe("Con không còn trong lớp của buổi này.");
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });
});

describe("RecordingList: link ngoài và file trên hệ thống", () => {
  const ext = (over: Partial<LivestreamRecording> = {}) =>
    ({ ...rec("x", "2026-10-09T01:55:00Z", 312), source: "external", import_status: "none", playback_url: "https://cdn.example.com/a.mp4", ...over }) as LivestreamRecording;

  it("chip nguồn: 'Link ngoài' cho link chưa lưu về, 'Đã lưu trên hệ thống' cho file hệ thống hoặc link đã lưu về", () => {
    render(<RecordingList query={query([ext(), { ...rec("h", "2026-10-09T02:00:00Z", 60) }, ext({ id: "d", source: "hosted", import_status: "done", started_at: "2026-10-09T03:00:00Z" })])} />);
    const items = screen.getAllByTestId("recording-item");
    expect(items[0].textContent).toContain("Link ngoài");
    expect(items[1].textContent).toContain("Đã lưu trên hệ thống");
    expect(items[2].textContent).toContain("Đã lưu trên hệ thống");
  });

  it("link ngoài lỗi phát: báo ngay link hết hạn/không truy cập được, không tự tải lại; Thử lại phát lại", async () => {
    const q = query([ext()]);
    render(<RecordingList query={q} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại bản ghi" }));
    expect(document.querySelector("video")?.getAttribute("src")).toBe("https://cdn.example.com/a.mp4");
    fireEvent.error(document.querySelector("video") as HTMLVideoElement);
    expect(q.refetch).not.toHaveBeenCalled();
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Link bản ghi đã hết hạn hoặc không còn truy cập được.");
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    await waitFor(() => expect(document.querySelector("video")).not.toBeNull());
    expect(q.refetch).toHaveBeenCalledTimes(1);
  });

  it("renderActions hiện dưới từng bản ghi", () => {
    render(<RecordingList query={query([ext()])} renderActions={(r) => <span>action-{r.id}</span>} />);
    expect(screen.getByText("action-x")).toBeTruthy();
  });
});

describe("RecordingList: giữ video khi danh sách được làm mới", () => {
  it("poll trả playback_url mới (ký lại) cho bản đang phát: giữ nguyên thẻ video, src và vị trí đang xem", () => {
    const first = rec("a", "2026-10-09T01:55:00Z", 312);
    const { rerender } = render(<RecordingList query={query([first])} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại bản ghi" }));
    const video = document.querySelector("video") as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("https://minio.local/a.mp4");
    video.currentTime = 120;
    rerender(<RecordingList query={query([{ ...first, playback_url: "https://minio.local/a.mp4?X-Amz-Date=2" }])} />);
    const after = document.querySelector("video") as HTMLVideoElement;
    expect(after).toBe(video);
    expect(after.getAttribute("src")).toBe("https://minio.local/a.mp4");
    expect(after.currentTime).toBe(120);
  });

  it("video lỗi: tải lại danh sách rồi mới đổi sang URL mới", async () => {
    const first = rec("a", "2026-10-09T01:55:00Z", 312);
    const fresh = { ...first, playback_url: "https://minio.local/a.mp4?sig=2" };
    const q = { ...query([first]), refetch: vi.fn(() => Promise.resolve({ data: [fresh] } as never)) };
    render(<RecordingList query={q} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại bản ghi" }));
    fireEvent.error(document.querySelector("video") as HTMLVideoElement);
    await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe("https://minio.local/a.mp4?sig=2"));
  });

  it("link ngoài phải https; file hệ thống nhận http/https mọi host (MinIO LAN, staging); scheme lạ bị chặn", () => {
    render(
      <RecordingList
        query={query([
          { ...rec("x", "2026-10-09T01:55:00Z", 312), source: "external", playback_url: "http://cdn.example.com/a.mp4" } as LivestreamRecording,
          { ...rec("y", "2026-10-09T02:55:00Z", 312), playback_url: "javascript:alert(1)" },
          { ...rec("z", "2026-10-09T03:55:00Z", 312), playback_url: "data:video/mp4;base64,AAAA" },
          { ...rec("lan", "2026-10-09T04:55:00Z", 312), playback_url: "http://192.168.1.20:9000/videos/a.mp4?X-Amz-Signature=1" },
        ])}
      />
    );
    expect(screen.getAllByText(/Chưa lấy được đường dẫn xem lại/)).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /Xem lại/ })).toHaveLength(1);
  });

  it("Thử lại sau lỗi: chờ có URL mới rồi mới gắn lại video (không gắn lại URL cũ đã hết hạn)", async () => {
    const first = rec("a", "2026-10-09T01:55:00Z", 312);
    let resolve: (v: unknown) => void = () => {};
    const q = { ...query([first]), refetch: vi.fn(() => Promise.resolve({ data: [first] } as never)) };
    render(<RecordingList query={q} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại bản ghi" }));
    fireEvent.error(document.querySelector("video") as HTMLVideoElement); // tự thử lại 1 lần
    await waitFor(() => expect(q.refetch).toHaveBeenCalledTimes(1));
    fireEvent.error(document.querySelector("video") as HTMLVideoElement); // lỗi lần 2 -> báo lỗi
    expect(document.querySelector("video")).toBeNull();
    q.refetch.mockImplementation(() => new Promise((r) => { resolve = r; }) as never);
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    // Đang tải URL mới: video chưa được gắn lại.
    expect(document.querySelector("video")).toBeNull();
    resolve({ data: [{ ...first, playback_url: "https://minio.local/a.mp4?sig=new" }] });
    await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe("https://minio.local/a.mp4?sig=new"));
  });
});

describe("RecordingList: tiêu đề phần của link ngoài", () => {
  const ext = (id: string, startedAt: string | null, part: number, duration: number) =>
    ({
      ...rec(id, startedAt ?? "", duration),
      started_at: startedAt,
      part,
      source: "external",
      import_status: "none",
      playback_url: `https://playback.eeo.cn/${id}.mp4`,
    }) as unknown as LivestreamRecording;

  it("giờ bắt đầu trùng nhau hoặc thiếu: ghi 'Phần N · <thời lượng>' thay cho ngày giờ", () => {
    render(
      <RecordingList
        query={query([
          ext("a", "2026-10-09T01:55:00Z", 1, 312),
          ext("b", "2026-10-09T01:55:00Z", 2, 1962),
          ext("c", null, 3, 60),
        ])}
      />
    );
    const items = screen.getAllByTestId("recording-item");
    expect(items[0].querySelector("p")?.textContent).toBe("Phần 1/3 · 5 phút 12 giây");
    expect(items[1].querySelector("p")?.textContent).toBe("Phần 2/3 · 32 phút 42 giây");
    expect(items[2].querySelector("p")?.textContent).toBe("Phần 3/3 · 1 phút 00 giây");
    expect(screen.queryByText(/Thời lượng/)).toBeNull();
  });

  it("giờ bắt đầu khác nhau: vẫn ghi ngày giờ, thời lượng ở dòng dưới; file hệ thống không đổi", () => {
    render(<RecordingList query={query([ext("a", "2026-10-09T01:55:00Z", 1, 312), ext("b", "2026-10-09T02:00:00Z", 2, 60)])} />);
    const items = screen.getAllByTestId("recording-item");
    expect(items[0].querySelector("p")?.textContent).toBe("Phần 1/2 · 09/10/2026 08:55");
    expect(items[0].textContent).toContain("Thời lượng 5 phút 12 giây");
  });
});
