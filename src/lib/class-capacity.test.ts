/**
 * Một luật sĩ số cho form tạo lớp và hộp "Sửa thông tin lớp": hai nơi từng lệch nhau (sửa lớp nhận "1e2", "1.0").
 */
import { describe, expect, it } from "vitest";
import { parseClassCapacity } from "./class-capacity";
import { validateClassInfo, type ClassInfoValues } from "./class-info-form";

const editValues = (maxStudents: string): ClassInfoValues => ({ name: "Lớp K1", description: "", maxStudents, startDate: "", endDate: "" });

describe("parseClassCapacity", () => {
  it.each([
    ["", { kind: "empty" }],
    ["   ", { kind: "empty" }],
    ["30", { kind: "valid", value: 30 }],
    [" 10 ", { kind: "valid", value: 10 }],
    ["1", { kind: "valid", value: 1 }],
    ["9007199254740991", { kind: "valid", value: 9007199254740991 }],
  ])("%j -> %j", (text, expected) => expect(parseClassCapacity(text)).toEqual(expected));

  it.each(["0", "-2", "3.5", "1.0", "1e2", "+5", "0x10", "abc", "9007199254740993"])("%j không hợp lệ", (text) => {
    expect(parseClassCapacity(text)).toEqual({ kind: "invalid" });
  });

  it.each(["", " 10 ", "30", "0", "1.0", "1e2", "3.5", "-2", "9007199254740993"])(
    "hộp sửa lớp dùng cùng luật: %j",
    (text) => {
      const invalid = parseClassCapacity(text).kind === "invalid";
      expect(Boolean(validateClassInfo(editValues(text), 0).maxStudents)).toBe(invalid);
    },
  );
});
