import Link from "next/link";
import { BackToClassesLink } from "./back-to-classes-link";
import { loginHref } from "@/lib/login-redirect";
import type { RoomUnavailableInfo } from "./room-unavailable-reason";

/** Màn "chưa vào được buổi học" của phòng live: tiêu đề + lý do, lối đi tiếp phù hợp (lịch học / danh sách lớp / đăng nhập / bản ghi). */
export function RoomUnavailableNotice({
  roomName,
  info,
  hideRecordings = false,
}: {
  roomName: string;
  info: RoomUnavailableInfo;
  /** Người ngoài lớp / bị mời ra: backend chặn bản ghi nên không gợi ý dù lý do khác cho phép. */
  hideRecordings?: boolean;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4 text-center text-white">
      <div>
        <h1 className="text-lg font-medium">{info.heading}</h1>
        <p className="mt-2 text-sm text-gray-400">{info.detail}</p>
        {/* C3: buổi đã kết thúc vẫn xem lại được bản ghi; buổi chưa bắt đầu / đã huỷ thì chưa có gì để xem. */}
        {info.showRecordings && !hideRecordings && (
          <p className="mt-4 text-sm">
            <Link href={`/rooms/${encodeURIComponent(roomName)}/recordings`} className="text-primary-300 underline hover:text-primary-200">
              Xem bản ghi của buổi học
            </Link>
          </p>
        )}
        {info.showLogin ? (
          <Link
            href={loginHref(`/rooms/${encodeURIComponent(roomName)}`)}
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-primary-600 px-6 py-2 text-sm font-medium text-white hover:bg-primary-700 sm:min-h-0"
          >
            Đăng nhập
          </Link>
        ) : (
          <BackToClassesLink to={info.backTo} />
        )}
      </div>
    </div>
  );
}
