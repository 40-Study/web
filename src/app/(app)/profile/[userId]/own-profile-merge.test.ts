import { describe, expect, it } from "vitest";
import type { User } from "@/components/profile";
import type { UserResponseDto } from "@/services/auth.service";
import { mergeOwnProfile } from "./own-profile-merge";

const PUBLIC: User = {
  id: "u1",
  fullName: "ten-cu",
  username: "u1",
  avatar: undefined,
  level: 3,
  totalXP: 120,
  streak: 2,
  createdAt: "2026-01-01T00:00:00Z",
};

const ME: UserResponseDto = {
  id: "u1",
  username: "nguyenvana",
  email: "a@x.vn",
  full_name: "Nguyễn Văn A",
  phone: "+84901234567",
  avatar_url: "https://cdn/a.png",
  date_of_birth: "2005-01-01",
  bio: "Sinh viên PTIT",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
};

describe("mergeOwnProfile", () => {
  it("chưa có /auth/me: giữ nguyên bản công khai, không có thông tin liên hệ", () => {
    expect(mergeOwnProfile(PUBLIC, undefined)).toEqual({ user: PUBLIC, contact: undefined });
  });

  it("ghép tên, ảnh, bio, tên đăng nhập và thông tin liên hệ từ hồ sơ đã lưu; giữ cấp / XP / chuỗi của bản công khai", () => {
    const { user, contact } = mergeOwnProfile(PUBLIC, ME);
    expect(user).toMatchObject({
      fullName: "Nguyễn Văn A",
      username: "nguyenvana",
      avatar: "https://cdn/a.png",
      bio: "Sinh viên PTIT",
      email: "a@x.vn",
      level: 3,
      totalXP: 120,
      streak: 2,
    });
    expect(contact).toEqual({ email: "a@x.vn", phone: "+84901234567", dateOfBirth: "2005-01-01" });
  });

  it("trường rỗng trong /auth/me không xoá giá trị đang có ở bản công khai", () => {
    const { user, contact } = mergeOwnProfile({ ...PUBLIC, avatar: "https://cdn/p.png" }, { ...ME, full_name: undefined, avatar_url: undefined, phone: undefined, date_of_birth: undefined });
    expect(user.fullName).toBe("ten-cu");
    expect(user.avatar).toBe("https://cdn/p.png");
    expect(contact).toEqual({ email: "a@x.vn", phone: undefined, dateOfBirth: undefined });
  });
});
