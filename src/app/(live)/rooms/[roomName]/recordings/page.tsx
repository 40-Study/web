"use client";

import { useParams } from "next/navigation";
import { RecordingList } from "@/components/meet/recording-list";
import { BackToClassesLink } from "../back-to-classes-link";
import { useLivestreamRecordings } from "../use-livestream-recording";

/**
 * Xem lại bản ghi của một buổi live (contract C3). Trang riêng vì sau khi buổi kết thúc thì không vào phòng được nữa
 * (join trả lỗi), nhưng bản ghi vẫn phải xem được. Quyền xem do backend xét (GV, thành viên lớp; người lạ 403).
 */
export default function SessionRecordingsPage() {
  const params = useParams();
  const sessionId = String(params.roomName ?? "");
  const recordings = useLivestreamRecordings(sessionId);

  return (
    <div className="dark h-full overflow-y-auto bg-gray-950 px-4 py-8 text-gray-100">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="text-xl font-semibold">Bản ghi buổi học</h1>
        <p className="mt-1 text-sm text-gray-400">
          Đường dẫn xem lại có hạn 1 giờ và được làm mới tự động khi hết hạn.
        </p>
        <RecordingList query={recordings} className="mt-6" />
        <BackToClassesLink />
      </div>
    </div>
  );
}
