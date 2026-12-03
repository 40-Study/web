import Link from "next/link";
import { Video } from "lucide-react";
import { liveRoomEntryNote, type LiveRoomEntry } from "@/lib/live-session-countdown";
import { cn } from "@/lib/utils";

/**
 * Lối vào phòng live dùng chung cho lịch, hộp chi tiết, khối "Hôm nay" và thẻ buổi live: nút "Vào phòng" khi vào được
 * (kèm "Chờ giáo viên bắt đầu" nếu phòng chưa chạy), hoặc chỉ dòng "Phòng mở lúc HH:mm" khi chưa tới giờ. Mỗi nơi tự
 * truyền kiểu nút của mình; bố cục (hàng/cột) do phần tử cha quyết định.
 */
export function LiveRoomEntryAction({
  entry,
  href,
  now,
  buttonClassName,
  noteClassName,
  showNote = true,
}: {
  entry: LiveRoomEntry;
  href: string;
  /** Cùng hệ giờ với `entry` (để nhãn "Phòng mở lúc" biết có phải hôm nay). */
  now: Date;
  buttonClassName?: string;
  noteClassName?: string;
  /** Tắt dòng trạng thái khi nơi dùng đã có nhãn thời gian riêng (thẻ buổi live có đếm ngược). */
  showNote?: boolean;
}) {
  if (entry.kind === "none") return null;
  const note = showNote ? liveRoomEntryNote(entry, now) : null;
  return (
    <>
      {entry.kind === "join" && (
        <Link href={href} prefetch={false} className={buttonClassName}>
          <Video className="h-4 w-4" aria-hidden="true" />
          Vào phòng
        </Link>
      )}
      {note && <span className={cn("text-xs text-muted-foreground", noteClassName)}>{note}</span>}
    </>
  );
}
