import { describe, expect, it } from "vitest";
import { buildVietQrPayload, crc16Ccitt, resolveBankBin } from "./vietqr";

/** Tách chuỗi EMVCo thành map ID → giá trị (một tầng). */
function parseTlv(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    out[id] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

const BASE = { bankName: "MBBank", accountNumber: "0123456789", amount: 499000, purpose: "PAY261130102030a1b2c3d4" };

describe("crc16Ccitt", () => {
  it("khớp giá trị kiểm chuẩn CRC-16/CCITT-FALSE của '123456789'", () => {
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });
});

describe("resolveBankBin", () => {
  it.each(["MBBank", "MB Bank", "mb", "Ngân hàng Quân đội"])("nhận '%s' là MB (970422)", (name) => {
    expect(resolveBankBin(name)).toBe("970422");
  });
  it("ngân hàng không có trong bảng → null", () => {
    expect(resolveBankBin("Vietcombank")).toBeNull();
  });
});

describe("buildVietQrPayload", () => {
  it("dựng đúng các trường Napas và CRC ở cuối", () => {
    const payload = buildVietQrPayload(BASE) as string;
    const top = parseTlv(payload);
    expect(top["00"]).toBe("01");
    expect(top["01"]).toBe("12");
    expect(top["53"]).toBe("704");
    expect(top["54"]).toBe("499000");
    expect(top["58"]).toBe("VN");
    expect(parseTlv(top["62"])["08"]).toBe(BASE.purpose);

    const merchant = parseTlv(top["38"]);
    expect(merchant["00"]).toBe("A000000727");
    expect(merchant["02"]).toBe("QRIBFTTA");
    expect(parseTlv(merchant["01"])).toEqual({ "00": "970422", "01": "0123456789" });

    expect(payload.slice(-8, -4)).toBe("6304");
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it("nhận số tiền dạng chuỗi decimal của backend", () => {
    expect(parseTlv(buildVietQrPayload({ ...BASE, amount: "150000" }) as string)["54"]).toBe("150000");
  });

  it.each([
    ["ngân hàng không có BIN", { bankName: "Vietcombank" }],
    ["số tài khoản có chữ", { accountNumber: "01234abc" }],
    ["số tiền lẻ", { amount: 1000.5 }],
    ["số tiền 0", { amount: 0 }],
    ["số tiền chuỗi rỗng", { amount: "" }],
    ["nội dung rỗng", { purpose: "" }],
    ["nội dung dài hơn 25 ký tự (app có thể cắt mất mã)", { purpose: "40STUDY PAY261130102030a1b2c3d4" }],
    ["nội dung có dấu tiếng Việt", { purpose: "thanh toán" }],
  ])("trả null khi %s", (_label, override) => {
    expect(buildVietQrPayload({ ...BASE, ...override })).toBeNull();
  });
});
