/**
 * Ô "Số học viên tối đa" của lớp (form tạo lớp và hộp "Sửa thông tin lớp" dùng chung một luật).
 *
 * Backend nhận `max_students` là số nguyên >= 1 (`validate:"omitempty,min=1"`, kiểu `*int`), không có cận trên. Ở web chỉ
 * nhận chữ số thập phân thuần sau khi bỏ khoảng trắng hai đầu: "1e2", "1.0", "3.5", "-2", "0" đều không hợp lệ, và số phải
 * nằm trong khoảng số nguyên an toàn của JavaScript để gửi đi không bị làm tròn.
 */
export type ClassCapacityParse =
  | { kind: "empty" }
  | { kind: "valid"; value: number }
  | { kind: "invalid" };

export function parseClassCapacity(text: string): ClassCapacityParse {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "empty" };
  if (!/^\d+$/.test(trimmed)) return { kind: "invalid" };
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value >= 1 ? { kind: "valid", value } : { kind: "invalid" };
}
