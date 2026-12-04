import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, NotFoundError } from "@/lib/errors";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { get } }));

import { myClassService } from "./my-class.service";

beforeEach(() => get.mockReset());

describe("myClassService.get", () => {
  it("gọi GET /courses/:id/my-class và trả lớp của học viên", async () => {
    const myClass = { class_id: "k1", class_name: "Lớp tối", status: "active", is_ended: false };
    get.mockResolvedValue({ data: { data: myClass } });
    await expect(myClassService.get("c1")).resolves.toEqual({ supported: true, myClass });
    expect(get).toHaveBeenCalledWith("/courses/c1/my-class");
  });

  it("data null: hỏi được nhưng học viên không ở lớp nào", async () => {
    get.mockResolvedValue({ data: { data: null } });
    await expect(myClassService.get("c1")).resolves.toEqual({ supported: true, myClass: null });
  });

  it("404 (backend cũ chưa có endpoint): supported=false để nơi dùng quay về is_member", async () => {
    get.mockRejectedValueOnce(new NotFoundError("nope"));
    await expect(myClassService.get("c1")).resolves.toEqual({ supported: false });
  });

  it("lỗi khác (5xx) vẫn ném: không giả vờ 'chưa có lớp'", async () => {
    const boom = new ApiError(500, "UNKNOWN", "Có lỗi xảy ra");
    get.mockRejectedValueOnce(boom);
    await expect(myClassService.get("c1")).rejects.toBe(boom);
  });
});

describe("myClassService.list", () => {
  it("gọi GET /me/classes và trả mọi lớp, kể cả lớp không gắn khoá", async () => {
    const rows = [
      { class_id: "k1", class_name: "Lớp danh bạ", status: "active", is_ended: false },
      { class_id: "k2", class_name: "Lớp React", status: "active", is_ended: false, course_id: "c1", course_title: "React" },
    ];
    get.mockResolvedValue({ data: { data: rows } });
    await expect(myClassService.list()).resolves.toEqual(rows);
    expect(get).toHaveBeenCalledWith("/me/classes");
  });

  it("data null coi như chưa có lớp; lỗi vẫn ném", async () => {
    get.mockResolvedValueOnce({ data: { data: null } });
    await expect(myClassService.list()).resolves.toEqual([]);
    const boom = new ApiError(500, "UNKNOWN", "Có lỗi xảy ra");
    get.mockRejectedValueOnce(boom);
    await expect(myClassService.list()).rejects.toBe(boom);
  });
});
