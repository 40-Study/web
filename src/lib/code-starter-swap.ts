/** Đổi ngôn ngữ trong trình soạn code: mã mẫu đi theo ngôn ngữ, mã người dùng đã sửa thì giữ nguyên. */

const normalise = (code: string) => code.replace(/\r\n/g, '\n').trim();

/**
 * Mã sau khi đổi ngôn ngữ: chỉ thay khi mã hiện tại là mã mẫu chưa sửa của ngôn ngữ cũ (hoặc trống) bằng mã mẫu
 * của ngôn ngữ mới. Mã người dùng đã sửa luôn được giữ nguyên.
 */
export function codeAfterLanguageChange(code: string, oldStarter: string, newStarter: string): string {
  const current = normalise(code);
  return current === '' || current === normalise(oldStarter) ? newStarter : code;
}
