"use client";

import { useState } from "react";
import { Can } from "@/components/guards";
import { PageHeader } from "@/components/common/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PERMISSIONS } from "@/lib/permissions";
import { InvoicesSection } from "./invoices-section";
import { PaymentReviewsSection } from "./payment-reviews-section";
import { SubscriptionsSection } from "./subscriptions-section";
import { TiersSection } from "./tiers-section";

/**
 * Phí sàn theo kỳ (backend #204): mức phí theo đối tượng + quy mô, gán cho giảng viên / trung tâm, theo dõi sắp hết
 * hạn / đã hết hạn, và đối chiếu hoá đơn. Chạy song song với % phí sàn trên mỗi đơn (Cấu hình hệ thống).
 */
export default function AdminPlatformFeePage() {
  const [tab, setTab] = useState("subscriptions");
  return (
    <Can permission={PERMISSIONS.SYSTEM_SETTINGS_MANAGE} fallback={<p className="text-sm">Bạn không có quyền quản lý phí sàn.</p>}>
      <div className="space-y-4">
        <PageHeader
          title="Phí sàn theo kỳ"
          description="Giảng viên và trung tâm đóng phí theo tháng, quý hoặc năm. Hết hạn thì tài khoản bị khoá cho tới khi gia hạn."
        />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="subscriptions">Đối tác</TabsTrigger>
            <TabsTrigger value="tiers">Mức phí</TabsTrigger>
            <TabsTrigger value="invoices">Hoá đơn</TabsTrigger>
            <TabsTrigger value="reviews">Đối soát</TabsTrigger>
          </TabsList>
          <TabsContent value="subscriptions">
            <SubscriptionsSection />
          </TabsContent>
          <TabsContent value="tiers">
            <TiersSection />
          </TabsContent>
          <TabsContent value="invoices">
            <InvoicesSection />
          </TabsContent>
          <TabsContent value="reviews">
            <PaymentReviewsSection />
          </TabsContent>
        </Tabs>
      </div>
    </Can>
  );
}
