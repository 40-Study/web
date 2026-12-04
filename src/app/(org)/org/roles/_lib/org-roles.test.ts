import { describe, expect, it } from "vitest";
import { ApiError, ForbiddenError } from "@/lib/errors";
import { describeOrgRoleError } from "./org-roles";

describe("describeOrgRoleError", () => {
  it("ORG_OWNER_ROLE_LOCKED: câu tiếng Việt, không gắn ô tên", () => {
    const view = describeOrgRoleError(new ForbiddenError("locked", "ORG_OWNER_ROLE_LOCKED"));
    expect(view.message).toMatch(/Vai Chủ tổ chức do hệ thống quản lý/);
    expect(view.field).toBeUndefined();
  });

  it("ROLE_NAME_RESERVED: gắn ô tên, nêu cả tên vai hệ thống lẫn vai mặc định", () => {
    const view = describeOrgRoleError(new ApiError(400, "ROLE_NAME_RESERVED", "reserved"));
    expect(view.field).toBe("name");
    expect(view.message).toMatch(/SYSTEM_ADMIN/);
    expect(view.message).toMatch(/ORG_ACCOUNTANT/);
  });

  it("ROLE_NAME_TAKEN gắn ô tên; ROLE_IN_USE báo gỡ vai trước", () => {
    expect(describeOrgRoleError(new ApiError(409, "ROLE_NAME_TAKEN", "taken")).field).toBe("name");
    expect(describeOrgRoleError(new ApiError(409, "ROLE_IN_USE", "in use")).message).toMatch(
      /gỡ vai/
    );
  });

  it("400 của validator backend: câu giới hạn độ dài", () => {
    const error = new ApiError(400, "UNKNOWN", "Validation failed", undefined, {
      message: "Validation failed",
      errors: [],
    });
    expect(describeOrgRoleError(error).message).toMatch(/Thông tin vai trò chưa hợp lệ/);
  });

  it("400/403 khác với message tiếng Anh: không lộ câu tiếng Anh, luôn ra câu tiếng Việt", () => {
    for (const error of [
      new ApiError(400, "UNKNOWN", "weird internal xyz"),
      new ApiError(400, "UNKNOWN", "role not found in org"),
      new ForbiddenError("forbidden: permission is outside organization scope"),
    ]) {
      const { message } = describeOrgRoleError(error);
      expect(message).toMatch(/[à-ỹ]/);
      expect(message).not.toMatch(/xyz|not found|outside organization/);
    }
  });
});
