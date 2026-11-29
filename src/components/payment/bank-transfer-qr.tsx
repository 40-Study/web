"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { buildVietQrPayload, type VietQrInput } from "@/lib/vietqr";

/**
 * Mã VietQR (Napas 247) cho dialog chuyển khoản: quét bằng app ngân hàng là điền sẵn tài khoản, số tiền
 * và nội dung. Không dựng được chuỗi an toàn (xem buildVietQrPayload) thì không hiện gì, học viên vẫn
 * chuyển khoản theo thông tin chữ bên dưới như trước.
 *
 * SVG từ thư viện `qrcode` (giống QR chứng chỉ): sắc nét, chạy được trong jsdom, không cần canvas.
 */
export function BankTransferQr(props: VietQrInput) {
  const { bankName, accountNumber, amount, purpose } = props;
  const payload = buildVietQrPayload({ bankName, accountNumber, amount, purpose });
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    setSvg(null);
    if (!payload) return;
    let cancelled = false;
    QRCode.toString(payload, { errorCorrectionLevel: "M", margin: 1, type: "svg" })
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setSvg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  if (!payload || !svg) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        role="img"
        aria-label="Mã VietQR chuyển khoản"
        data-testid="bank-transfer-qr"
        data-payload={payload}
        className="h-44 w-44 rounded-lg border bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
        // SVG do thư viện qrcode sinh; payload chỉ gồm chữ số và ASCII đã lọc trong buildVietQrPayload.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-center text-xs text-muted-foreground">
        Quét bằng ứng dụng ngân hàng (VietQR / Napas 247) để điền sẵn số tiền và nội dung
      </p>
    </div>
  );
}
