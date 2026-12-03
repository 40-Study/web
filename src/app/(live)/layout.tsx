"use client";

// Stylesheet của LiveKit phải nạp thì ParticipantTile/TrackToggle... mới có bố cục. Toàn bộ selector là `.lk-*` hoặc
// `[data-lk-theme]` (không có html/body/:root/*), nên chỉ áp lên phần tử mang data-lk-theme của phòng và không lan ra app.
import "@livekit/components-styles";
import { RoleGuard } from "@/components/guards";
import { DOMAIN_ACCESS_POLICY } from "@/lib/domain-access-policy";

export default function LiveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard roles={[...DOMAIN_ACCESS_POLICY.classroom]}>
      <div className="h-dvh w-full overflow-hidden bg-slate-950">
        {children}
      </div>
    </RoleGuard>
  );
}
