"use client";

import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { usePulseSharing } from "@/lib/pulse-sharing-preference";

/**
 * Nút "Riêng tư" luôn có trên thanh công cụ của học sinh: nói rõ cái gì được đo, ai xem được, và cho tắt chia sẻ nhịp
 * lớp theo thời gian thực (tắt là ngừng gửi thật, xem `useClassPulsePublisher`). Không đụng tới luồng bật camera tuỳ chọn.
 */
export function AttentionPrivacyPopover() {
  const [sharing, setSharing] = usePulseSharing();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className="rl-tool h-auto" title="Quyền riêng tư của việc theo dõi chú ý" aria-label="Quyền riêng tư của việc theo dõi chú ý" data-tool="attentionPrivacy">
          <ShieldCheck size={20} aria-hidden="true" />
          <span className="rl-tool__label">Riêng tư</span>
        </Button>
      </PopoverTrigger>
      {/* Popover render qua portal vào <body>: mang class `dark` vì phòng học luôn là giao diện tối. */}
      <PopoverContent side="left" align="end" className="dark w-80 space-y-3 p-4 text-sm" data-testid="attention-privacy">
        <h2 className="text-sm font-semibold">Giáo viên thấy gì về bạn?</h2>
        <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
          <li>
            Được đo: trạng thái tập trung (tập trung, lơ đễnh, mất tập trung), bạn có đang ở tab này không và camera có bật không. Nếu bạn bật camera,
            hướng nhìn được ước lượng ngay trên trình duyệt của bạn.
          </li>
          <li>Không có hình ảnh hay video nào rời khỏi máy bạn; chỉ các chỉ số tổng hợp được gửi đi.</li>
          <li>Chỉ giáo viên của lớp này xem được, không phải các bạn khác.</li>
          <li>
            Phụ huynh đã liên kết chỉ nhận một thông báo ngắn (điểm tập trung, số phút rời lớp) khi 15 phút liền bạn kém tập trung, tối đa 3 lần mỗi
            buổi.
          </li>
          <li>
            Tắt công tắc thì dừng việc gửi trực tiếp và phụ huynh không nhận thông báo giữa buổi; chỉ số tổng hợp mỗi 30 giây vẫn nằm trong báo cáo sau
            buổi học.
          </li>
          <li>Khi bạn làm bài tập trong lớp, việc đo tạm dừng.</li>
        </ul>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
          <Label htmlFor="pulse-sharing-switch" className="text-xs font-medium leading-snug">
            Chia sẻ trạng thái với giáo viên theo thời gian thực
          </Label>
          <Switch id="pulse-sharing-switch" checked={sharing} onCheckedChange={setSharing} aria-label="Chia sẻ trạng thái chú ý với giáo viên theo thời gian thực" />
        </div>
        <p className="text-xs text-muted-foreground" role="status">
          {sharing
            ? "Đang chia sẻ. Bạn có thể tắt bất cứ lúc nào."
            : "Đã tắt: giáo viên không còn nhận trạng thái chú ý của bạn trực tiếp trong buổi học."}
        </p>
      </PopoverContent>
    </Popover>
  );
}
