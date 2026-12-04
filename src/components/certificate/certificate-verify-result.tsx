import Link from "next/link";
import type { VerifyCertificateResponse } from "@/services/certificate.service";
import { CertificateView } from "./certificate-view";
import { Button } from "@/components/ui/button";

/**
 * Kết quả tra cứu chứng chỉ — TRANG CÔNG KHAI, ai cũng xem được.
 *
 * Chỉ hiển thị đúng các trường backend trả trong VerifyCertificateResponseDTO
 * (valid, certificate_number, user_name, course_name, issued_at).
 * KHÔNG gọi thêm endpoint cần đăng nhập, KHÔNG hiện user_id/enrollment_id —
 * đây là trang public, mọi thứ hiện ra là công khai với cả internet.
 */
export function CertificateVerifyResult({
  result,
  certificateNumber,
  verifyUrl,
}: {
  result: VerifyCertificateResponse | null;
  certificateNumber: string;
  verifyUrl?: string;
}) {
  const isValid = result?.valid === true;

  // Chứng chỉ có thật nhưng bị thu hồi (đơn mua khoá đã hoàn tiền): nói rõ "đã thu hồi" thay vì "không
  // tìm thấy". Backend không trả tên người học / khoá học cho mã đã thu hồi và trang này cũng không hiện.
  if (!isValid && result?.revoked === true) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
        <h1 className="text-lg font-semibold text-amber-800 dark:text-amber-300">Chứng chỉ đã bị thu hồi</h1>
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
          Mã <span className="font-mono font-medium">{certificateNumber}</span> từng được cấp nhưng đã bị thu
          hồi nên không còn giá trị.
        </p>
        <Button
          asChild
          variant="outline"
          className="mt-4 border-amber-300 text-amber-700 hover:bg-amber-100 hover:text-amber-700 dark:border-amber-500/30 dark:text-amber-300 dark:hover:bg-amber-500/15"
        >
          <Link href="/certificates/verify">Tra cứu mã khác</Link>
        </Button>
      </div>
    );
  }

  if (!isValid) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-500/30 dark:bg-red-500/10">
        <h1 className="text-lg font-semibold text-red-800 dark:text-red-300">
          Không tìm thấy chứng chỉ
        </h1>
        <p className="mt-2 text-sm text-red-700 dark:text-red-300">
          Mã{" "}
          <span className="font-mono font-medium">{certificateNumber}</span>{" "}
          không hợp lệ hoặc không tồn tại trong hệ thống.
        </p>
        <Button
          asChild
          variant="outline"
          className="mt-4 border-red-300 text-red-700 hover:bg-red-100 hover:text-red-700 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/15"
        >
          <Link href="/certificates/verify">Tra cứu mã khác</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="mx-auto max-w-xl rounded-xl border border-green-200 bg-green-50 p-4 text-center dark:border-green-500/30 dark:bg-green-500/10">
        <p className="text-sm font-semibold text-green-800 dark:text-green-300">
          ✓ Chứng chỉ hợp lệ
        </p>
        <p className="mt-1 text-xs text-green-700 dark:text-green-300">
          Được cấp bởi ForteX và đã xác minh trong hệ thống.
        </p>
      </div>

      <CertificateView
        userName={result.user_name ?? "—"}
        courseName={result.course_name ?? "—"}
        certificateNumber={result.certificate_number}
        issuedAt={result.issued_at}
        verifyUrl={verifyUrl}
      />
    </div>
  );
}
