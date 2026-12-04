/**
 * E2E — nhắn tin giáo viên ↔ học viên/phụ huynh (teacher new conversation).
 *
 * Chạy trên stack local theo backend/docs/local-development-seed.md: backend :5001, web dev server.
 * Tài khoản seed dùng chung mật khẩu Demo@123. Không hardcode gì khác: mọi tên lấy từ danh bạ seed.
 *
 * Trạng thái dùng lại giữa các lần chạy: hội thoại DM giữa teacher1 và student6 có thể đã tồn tại từ lần chạy
 * trước. Test này chấp nhận cả hai đường (tạo mới hoặc mở lại) vì mỗi lần gửi một nội dung duy nhất.
 *
 * Cookie phiên gắn với host: phải mở app qua `localhost` (cùng host với NEXT_PUBLIC_API_URL). Xem
 * playwright.config.ts (E2E_BASE_URL).
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

const PASSWORD = "Demo@123";
const TEACHER = { email: "teacher1@demo.com" };
const STUDENT6 = { email: "student6@demo.com", name: "Ngô Minh Khôi" };
const PARENT3_NAME = "Lý Thị Hoa"; // parent3: đã tắt liên hệ giáo viên -> không có trong danh bạ
const PARENT2_NAME = "Ngô Văn Hùng"; // parent2: cho phép liên hệ -> đối chứng dương tính
const STUDENT8_NAME = "Trịnh Quốc Bảo"; // student8: đã chặn teacher1 -> dòng vô hiệu

/** Dựng cả quá trình trang đầu tiên (Next dev compile lần đầu chậm) — không dùng timeout mặc định 30s. */
test.setTimeout(120_000);
// Chạy tuần tự trong một worker để chỉ đăng nhập đúng một lần mỗi tài khoản (xem captureSession).
test.describe.configure({ mode: "serial" });

/**
 * Đăng nhập qua form. Tài khoản có nhiều vai (giáo viên có vai hệ thống + vai tổ chức) sẽ đi qua màn chọn vai:
 * chọn thẻ "Giảng viên" rồi "Tiếp tục", đúng luồng người dùng thật.
 */
async function login(page: Page, email: string, role?: RegExp) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();

  await expect(page).not.toHaveURL(/\/login(\?|$|\/?$)/, { timeout: 60_000 });
  if (page.url().includes("/login/role")) {
    expect(role, "tài khoản có màn chọn vai cần khai báo vai muốn dùng").toBeDefined();
    await page.getByRole("radio", { name: role! }).click();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });
  }
}

type SessionState = Awaited<ReturnType<BrowserContext["storageState"]>>;

/**
 * Đăng nhập MỘT lần cho mỗi tài khoản rồi lưu storage state. Backend giới hạn đăng nhập (429 khi bắn liên tiếp
 * vài lần), nên mỗi test mở context mới từ state này thay vì đăng nhập lại. Mỗi test vẫn độc lập: context riêng.
 */
async function captureSession(browser: Browser, email: string, role?: RegExp): Promise<SessionState> {
  const context = await browser.newContext();
  try {
    await login(await context.newPage(), email, role);
    return await context.storageState();
  } finally {
    await context.close();
  }
}

// Cache phiên giữa các lần chạy (thư mục tạm của OS, không nằm trong repo). Playwright xoá test-results/ mỗi lần
// chạy nên không dùng thư mục đó. Phiên cũ được kiểm tra bằng cách mở /messages; hỏng thì đăng nhập lại.
const SESSION_DIR = path.join(os.tmpdir(), "fortex-e2e-sessions");

async function isStillLoggedIn(browser: Browser, session: SessionState): Promise<boolean> {
  const context = await browser.newContext({ storageState: session });
  try {
    const page = await context.newPage();
    await page.goto("/messages");
    await page.waitForLoadState("domcontentloaded");
    return !page.url().includes("/login");
  } finally {
    await context.close();
  }
}

async function loadOrCaptureSession(browser: Browser, email: string, role?: RegExp): Promise<SessionState> {
  const file = path.join(SESSION_DIR, `${email}.json`);
  const cached: SessionState | null = await readFile(file, "utf8").then(JSON.parse, () => null);
  if (cached && (await isStillLoggedIn(browser, cached))) return cached;

  const fresh = await captureSession(browser, email, role);
  await mkdir(SESSION_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(fresh), { mode: 0o600 });
  return fresh;
}

/** Mở "Tin nhắn mới" của giáo viên và chờ danh bạ tải xong (ô tìm hiện ra). */
async function openTeacherNewConversation(page: Page) {
  await page.goto("/messages");
  await page.getByRole("button", { name: "Tin nhắn mới" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Tìm liên hệ")).toBeVisible();
  return dialog;
}

test.describe("nhắn tin giáo viên", () => {
  let teacherSession: SessionState;
  let studentSession: SessionState;

  test.beforeAll(async ({ browser }, testInfo) => {
    // Đăng nhập hai tài khoản + compile trang đầu của Next dev có thể vượt timeout 30s của hook.
    testInfo.setTimeout(120_000);
    teacherSession = await loadOrCaptureSession(browser, TEACHER.email, /^Giảng viên/);
    studentSession = await loadOrCaptureSession(browser, STUDENT6.email);
  });

  test("giáo viên nhắn học viên qua 'Tin nhắn mới', học viên nhận được tin", async ({ browser }) => {
    const message = `E2E GV→HV ${Date.now()}`;
    const teacherCtx = await browser.newContext({ storageState: teacherSession });
    const studentCtx = await browser.newContext({ storageState: studentSession });
    try {
      const teacher = await teacherCtx.newPage();
      const dialog = await openTeacherNewConversation(teacher);
      await dialog.getByLabel("Tìm liên hệ").fill(STUDENT6.name);
      await dialog.getByRole("button", { name: `Nhắn tin cho ${STUDENT6.name}` }).click();

      // Chọn liên hệ mở đúng hội thoại: URL mang ?conversation=, khung chat hiện tên học viên.
      await expect(teacher).toHaveURL(/\/messages\?conversation=/);
      const teacherChat = teacher.getByTestId("conversation-chat-panel");
      await expect(teacherChat.getByText(STUDENT6.name).first()).toBeVisible();

      await teacherChat.getByLabel("Nhập tin nhắn").fill(message);
      await teacherChat.getByRole("button", { name: "Gửi tin nhắn" }).click();
      await expect(teacherChat.getByText(message)).toBeVisible();

      const student = await studentCtx.newPage();
      await student.goto("/messages");
      // Hội thoại với giáo viên nằm trong danh sách bên trái; mở nó rồi tìm tin vừa gửi.
      await student.getByRole("button", { name: /Nguyễn Văn A/ }).first().click();
      await expect(student.getByTestId("conversation-chat-panel").getByText(message)).toBeVisible({ timeout: 30_000 });
    } finally {
      await teacherCtx.close();
      await studentCtx.close();
    }
  });

  test("nút nhắn tin ở /teacher/students mở đúng hội thoại với học viên", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: teacherSession });
    try {
      const teacher = await ctx.newPage();
      await teacher.goto("/teacher/students?view=list");
      await teacher.getByRole("button", { name: `Nhắn tin cho ${STUDENT6.name}` }).first().click();

      await expect(teacher).toHaveURL(/\/messages\?conversation=/);
      const chat = teacher.getByTestId("conversation-chat-panel");
      await expect(chat.getByText(STUDENT6.name).first()).toBeVisible();
      await expect(chat.getByLabel("Nhập tin nhắn")).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test("danh bạ giáo viên: phụ huynh đã tắt liên hệ không hiện, học viên đã chặn bị vô hiệu", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: teacherSession });
    try {
      const teacher = await ctx.newPage();
      const dialog = await openTeacherNewConversation(teacher);

      // Đối chứng dương tính trước: phụ huynh được phép liên hệ phải hiện, nên danh bạ đã tải xong.
      await dialog.getByRole("tab", { name: /^Phụ huynh/ }).click();
      await dialog.getByLabel("Tìm liên hệ").fill(PARENT2_NAME);
      await expect(dialog.getByRole("button", { name: `Nhắn tin cho ${PARENT2_NAME}` })).toBeVisible();

      // parent3 đã tắt liên hệ giáo viên: tìm đúng tên thì phải báo không có kết quả, không có nút nhắn.
      await dialog.getByLabel("Tìm liên hệ").fill(PARENT3_NAME);
      await expect(dialog.getByText(`Không tìm thấy “${PARENT3_NAME}”.`)).toBeVisible();
      await expect(dialog.getByRole("button", { name: `Nhắn tin cho ${PARENT3_NAME}` })).toHaveCount(0);

      // student8 đã chặn teacher1: dòng hiện nhưng không bấm được và có nhãn "Đã chặn".
      await dialog.getByRole("tab", { name: /^Học viên/ }).click();
      await dialog.getByLabel("Tìm liên hệ").fill(STUDENT8_NAME);
      const blockedRow = dialog.getByRole("button", { name: `Nhắn tin cho ${STUDENT8_NAME}` });
      await expect(blockedRow).toBeVisible();
      await expect(blockedRow).toBeDisabled();
      await expect(blockedRow.getByText("Đã chặn")).toBeVisible();
    } finally {
      await ctx.close();
    }
  });
});
