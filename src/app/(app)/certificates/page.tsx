"use client";

import Link from "next/link";
import { useState } from "react";
import { CertificateCard } from "@/components/certificate/certificate-card";
import { QueryState } from "@/components/common/query-state";
import { useMyCertificates } from "@/hooks/queries/use-certificates";
import { useRoleAwareHref } from "@/hooks/use-role-aware-href";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

const PAGE_SIZE = 12;

export default function MyCertificatesPage() {
  const roleAwareHref = useRoleAwareHref();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useMyCertificates({
    page,
    page_size: PAGE_SIZE,
  });

  const certificates = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            Chứng chỉ của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Chứng chỉ nhận được sau khi hoàn thành khoá học.
          </p>
        </div>
        <Link
          href="/certificates/verify"
          className="rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted/50"
        >
          Tra cứu chứng chỉ
        </Link>
      </header>

      {/* Q10 #148 H1: refetch nền lỗi mà còn dữ liệu cache (kể cả danh sách rỗng) thì giữ nội dung + báo "Thử lại". */}
      {isError && data !== undefined && <StaleDataNotice resourceLabel="danh sách chứng chỉ" onRetry={() => refetch()} />}

      {isLoading ? (
        <div className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
          Đang tải…
        </div>
      ) : isError && data === undefined ? (
        // Q9-STU-01: lỗi API không được đọc thành "Bạn chưa có chứng chỉ nào".
        // L1: lỗi ở trang 2+ không có dữ liệu để tính tổng trang, nên giữ nút "Trước" để người dùng quay lại.
        <>
          <QueryState isError error={error} onRetry={() => refetch()}>
            {null}
          </QueryState>
          {page > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-gray-50"
              >
                Trước
              </button>
              <span className="text-muted-foreground">Trang {page}</span>
            </div>
          )}
        </>
      ) : certificates.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Bạn chưa có chứng chỉ nào. Hoàn thành một khoá học để nhận chứng
            chỉ đầu tiên.
          </p>
          <Link
            href={roleAwareHref("/my-courses")}
            className="mt-4 inline-block rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
          >
            Tới khoá học của tôi
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {certificates.map((c) => (
              <CertificateCard key={c.id} certificate={c} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-muted/50 disabled:opacity-50"
              >
                Trước
              </button>
              <span className="text-muted-foreground">
                Trang {page}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-muted/50 disabled:opacity-50"
              >
                Sau
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
