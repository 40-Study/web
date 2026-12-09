import { describe, expect, it } from "vitest";
import { resolveStageScreen, sortScreens } from "./screen-share-stage-selection";

const screen = (identity: string, attributes?: Record<string, string>) => ({ participant: { identity, attributes } });

describe("sortScreens / resolveStageScreen", () => {
  const student = screen("s-1");
  const otherStudent = screen("s-0");
  const manager = screen("ta-9", { manager: "true" });
  const host = screen("t-1");

  it("host trước, rồi người điều hành, rồi học sinh; cùng bậc theo identity", () => {
    const sorted = sortScreens([student, manager, otherStudent, host], "t-1").map((s) => s.participant.identity);
    expect(sorted).toEqual(["t-1", "ta-9", "s-0", "s-1"]);
  });

  it("thứ tự track khác nhau vẫn cho cùng một màn hình mặc định", () => {
    const a = resolveStageScreen([student, host], "t-1");
    const b = resolveStageScreen([host, student], "t-1");
    expect(a?.participant.identity).toBe("t-1");
    expect(b?.participant.identity).toBe("t-1");
  });

  it("không có host: người điều hành thắng học sinh", () => {
    expect(resolveStageScreen([student, manager], "t-1")?.participant.identity).toBe("ta-9");
  });

  it("người xem chọn màn hình khác thì giữ lựa chọn, kể cả học sinh", () => {
    expect(resolveStageScreen([host, student], "t-1", "s-1")?.participant.identity).toBe("s-1");
  });

  it("màn hình đã chọn không còn chia sẻ thì quay về mặc định", () => {
    expect(resolveStageScreen([host], "t-1", "s-1")?.participant.identity).toBe("t-1");
  });

  it("không ai chia sẻ thì không có màn hình", () => {
    expect(resolveStageScreen([], "t-1")).toBeUndefined();
  });

  it("không đổi mảng gốc", () => {
    const list = [student, host];
    sortScreens(list, "t-1");
    expect(list[0]).toBe(student);
  });
});
