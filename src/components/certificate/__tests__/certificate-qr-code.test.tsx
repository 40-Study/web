/**
 * G24: mã QR trỏ tới trang verify công khai + nút tải ảnh PNG.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const toDataURL = vi.fn().mockResolvedValue("data:image/png;base64,AAAA");
vi.mock("qrcode", async (importOriginal) => {
  const actual = await importOriginal<typeof import("qrcode")>();
  // Hiển thị dùng toString(svg) thật; chỉ thay toDataURL vì jsdom không có canvas.
  return { default: { ...actual, toString: actual.toString, toDataURL: (...a: unknown[]) => toDataURL(...a) } };
});

import { CertificateQrCode, DownloadCertificateQrButton } from "../certificate-qr-code";

const URL_VERIFY = "https://fortex.vn/certificates/verify/CERT-2026-0001";

describe("CertificateQrCode", () => {
  it("vẽ SVG QR cho đúng URL xác minh", async () => {
    render(<CertificateQrCode value={URL_VERIFY} />);
    const box = screen.getByTestId("certificate-qr");
    await waitFor(() => expect(box.querySelector("svg")).not.toBeNull());
    expect(box.getAttribute("aria-label")).toBe("Mã QR xác minh chứng chỉ");
  });

  it("tải ảnh PNG mã hoá đúng URL, tên file theo mã chứng chỉ", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<DownloadCertificateQrButton value={URL_VERIFY} certificateNumber="CERT/2026 0001" />);
    fireEvent.click(screen.getByRole("button", { name: "Tải ảnh QR" }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(toDataURL.mock.calls[0][0]).toBe(URL_VERIFY);
    const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe("qr-chung-chi-CERT_2026_0001.png");
    expect(anchor.href).toBe("data:image/png;base64,AAAA");
    click.mockRestore();
  });
});
