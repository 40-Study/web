import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { post } }));

import { runJudge0 } from "./judgeApi";
import { LANGUAGES } from "../config/languages";

const python = LANGUAGES.find((l) => l.ext === ".py")!;
const reply = (data: Record<string, unknown>) =>
  post.mockResolvedValue({ data: { stdout: "", stderr: "", time: "0.1", memory: 1, exit_code: 0, ...data } });

beforeEach(() => post.mockReset());

describe("runJudge0", () => {
  it("quá thời gian (exit_code 0) lấy trạng thái từ status_id, không thành Accepted", async () => {
    reply({ status_id: 5, verdict: "TIME_LIMIT" });
    expect((await runJudge0(python.id, "while True: pass", "")).status).toEqual({ id: 5, description: "TIME_LIMIT" });
  });

  it("chạy bình thường vẫn là Accepted", async () => {
    reply({ status_id: 3, verdict: "ACCEPTED" });
    expect((await runJudge0(python.id, "print(1)", "")).status).toEqual({ id: 3, description: "Accepted" });
  });

  it("backend cũ không có status_id: exit_code khác 0 là lỗi khi chạy", async () => {
    reply({ exit_code: 1 });
    expect((await runJudge0(python.id, "exit(1)", "")).status?.id).toBe(11);
  });
});
