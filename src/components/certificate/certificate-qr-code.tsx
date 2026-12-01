"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * G24: mã QR trỏ tới trang xác minh công khai `/certificates/verify/:number`.
 *
 * Hiển thị bằng SVG (`QRCode.toString`, không cần canvas) để in/lưu PDF sắc nét và chạy được trong jsdom; nút tải
 * dùng PNG (`toDataURL`, canvas của trình duyệt) vì ảnh PNG dễ chèn vào CV/tài liệu hơn SVG.
 * Mức sửa lỗi "M": đủ chịu vết xước khi in, ô vẫn thưa để quét bằng điện thoại.
 */
const QR_OPTIONS = { errorCorrectionLevel: "M" as const, margin: 1 };

export function CertificateQrCode({ value, className }: { value: string; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    QRCode.toString(value, { ...QR_OPTIONS, type: "svg" })
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (failed) return null;
  return (
    <div
      role="img"
      aria-label="Mã QR xác minh chứng chỉ"
      data-testid="certificate-qr"
      className={cn("h-24 w-24 bg-card [&>svg]:h-full [&>svg]:w-full", className)}
      // Chuỗi SVG do thư viện qrcode sinh từ URL của chính site (không có nội dung người dùng nhập vào markup).
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}

/** Tải ảnh PNG của mã QR xác minh, tên file theo mã chứng chỉ. */
export function DownloadCertificateQrButton({ value, certificateNumber }: { value: string; certificateNumber: string }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const dataUrl = await QRCode.toDataURL(value, { ...QR_OPTIONS, width: 512 });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `qr-chung-chi-${certificateNumber.replace(/[^A-Za-z0-9_-]/g, "_")}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      toast.error("Không tạo được ảnh QR, vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void download()}
      disabled={busy || !value}
      className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground/85 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
    >
      {busy ? "Đang tạo ảnh…" : "Tải ảnh QR"}
    </button>
  );
}
