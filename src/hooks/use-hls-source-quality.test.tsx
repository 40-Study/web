/**
 * G15: menu chất lượng đổi `hls.currentLevel` thật (Tự động = -1), hiện mức đang phát, giữ lựa chọn
 * qua lần nạp lại do URL ký hết hạn.
 */

import { useRef } from "react";
import userEvent from "@testing-library/user-event";
import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AUTO_LEVEL, toQualityLevels, useHlsSource } from "./use-hls-source";
import { VideoQualityMenu } from "@/components/lesson/video-quality-menu";

const fake = vi.hoisted(() => {
  type Handler = (event: string, data: unknown) => void;
  const instances: FakeHls[] = [];
  class FakeHls {
    static isSupported = () => true;
    static Events = {
      FRAG_LOADED: "hlsFragLoaded",
      MANIFEST_PARSED: "hlsManifestParsed",
      LEVEL_SWITCHED: "hlsLevelSwitched",
      ERROR: "hlsError",
    };
    static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" };
    static ErrorDetails = { MANIFEST_PARSING_ERROR: "manifestParsingError" };
    handlers: Record<string, Handler[]> = {};
    currentLevel = -1;
    constructor() {
      instances.push(this);
    }
    on(event: string, fn: Handler) {
      (this.handlers[event] ??= []).push(fn);
    }
    loadSource() {}
    attachMedia() {}
    recoverMediaError() {}
    destroy() {}
    emit(event: string, data: unknown) {
      this.handlers[event]?.forEach((fn) => fn(event, data));
    }
  }
  return { FakeHls, instances };
});

vi.mock("hls.js", () => ({ default: fake.FakeHls }));

const SRC = "/api/hls/11111111-2222-3333-4444-555555555555/master.m3u8?exp=1&sig=a";
const SRC_RENEWED = "/api/hls/11111111-2222-3333-4444-555555555555/master.m3u8?exp=2&sig=b";
const LEVELS = [
  { height: 360, bitrate: 800_000 },
  { height: 720, bitrate: 2_500_000 },
  { height: 1080, bitrate: 5_000_000 },
];

function Harness({ refresh }: { refresh?: () => Promise<string | null> }) {
  const ref = useRef<HTMLVideoElement>(null);
  const q = useHlsSource(ref, SRC, { refreshSource: refresh });
  return (
    <div>
      <video ref={ref} />
      <VideoQualityMenu
        levels={q.levels}
        selectedLevel={q.selectedLevel}
        activeLevel={q.activeLevel}
        open
        onToggle={() => {}}
        onSelect={q.selectLevel}
      />
    </div>
  );
}

async function mount(refresh?: () => Promise<string | null>) {
  fake.instances.length = 0;
  render(<Harness refresh={refresh} />);
  await waitFor(() => expect(fake.instances.length).toBe(1));
  act(() => fake.instances[0].emit("hlsManifestParsed", { levels: LEVELS }));
}

describe("chọn chất lượng HLS", () => {
  it("menu liệt kê mức thật của manifest, cao → thấp, kèm Tự động", async () => {
    await mount();
    const items = screen.getAllByRole("menuitemradio").map((el) => el.textContent);
    expect(items).toEqual(["Tự động", "1080p", "720p", "360p"]);
    expect(screen.getByRole("menuitemradio", { name: "Tự động" }).getAttribute("aria-checked")).toBe("true");
  });

  it("chọn 720p gán hls.currentLevel = index gốc (1); Tự động gán -1", async () => {
    await mount();
    await userEvent.click(screen.getByRole("menuitemradio", { name: "720p" }));
    expect(fake.instances[0].currentLevel).toBe(1);
    expect(screen.getByRole("menuitemradio", { name: "720p" }).getAttribute("aria-checked")).toBe("true");

    await userEvent.click(screen.getByRole("menuitemradio", { name: /Tự động/ }));
    expect(fake.instances[0].currentLevel).toBe(AUTO_LEVEL);
  });

  it("hiện mức đang phát thật sau LEVEL_SWITCHED", async () => {
    await mount();
    act(() => fake.instances[0].emit("hlsLevelSwitched", { level: 0 }));
    expect(screen.getByTestId("quality-active-label").textContent).toBe("360p");
    expect(screen.getByRole("menuitemradio", { name: "Tự động (360p)" })).toBeTruthy();
  });

  it("URL ký hết hạn → instance mới vẫn áp lại mức đã chọn", async () => {
    const refresh = vi.fn().mockResolvedValue(SRC_RENEWED);
    await mount(refresh);
    await userEvent.click(screen.getByRole("menuitemradio", { name: "1080p" }));

    act(() => fake.instances[0].emit("hlsError", { fatal: true, type: "networkError", response: { code: 403 } }));
    await waitFor(() => expect(fake.instances.length).toBe(2));
    act(() => fake.instances[1].emit("hlsManifestParsed", { levels: LEVELS }));

    expect(fake.instances[1].currentLevel).toBe(2);
  });

  it("một mức (hoặc không phải HLS) → không hiện menu giả", () => {
    render(
      <VideoQualityMenu levels={toQualityLevels([{ height: 720, bitrate: 1 }])} selectedLevel={-1} activeLevel={0} open onToggle={() => {}} onSelect={() => {}} />
    );
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("toQualityLevels", () => {
  it("trùng chiều cao thì thêm bitrate; thiếu chiều cao thì dùng bitrate", () => {
    expect(
      toQualityLevels([
        { height: 720, bitrate: 1_500_000 },
        { height: 720, bitrate: 3_000_000 },
        { bitrate: 400_000 },
      ]).map((l) => [l.index, l.label])
    ).toEqual([
      [1, "720p · 3000 kbps"],
      [0, "720p · 1500 kbps"],
      [2, "400 kbps"],
    ]);
  });
});
