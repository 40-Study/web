"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cleanCertificateNumber } from "@/lib/certificate-number";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Form tra cứu chứng chỉ — công khai, không cần đăng nhập.
 * Điều hướng sang /certificates/verify/[number] để kết quả có URL chia sẻ được.
 */
export default function VerifyCertificateFormPage() {
  const router = useRouter();
  const [number, setNumber] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = cleanCertificateNumber(number);
    if (!trimmed) return;
    router.push(`/certificates/verify/${encodeURIComponent(trimmed)}`);
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-foreground">
        Tra cứu chứng chỉ
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Nhập mã chứng chỉ để kiểm tra tính hợp lệ và xem thông tin người được
        cấp.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
        <Input
          type="text"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="Ví dụ: CERT-2026-0001"
          aria-label="Mã chứng chỉ"
          className="flex-1"
        />
        <Button type="submit" disabled={!cleanCertificateNumber(number)}>
          Tra cứu
        </Button>
      </form>
    </div>
  );
}
