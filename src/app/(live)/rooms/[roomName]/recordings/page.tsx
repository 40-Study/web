"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { RecordingList } from "@/components/meet/recording-list";
import { AddExternalRecordingForm } from "@/components/meet/external-recording-teacher-tools";
import { ImportExternalRecordingAction } from "@/components/meet/external-recording-import-action";
import { DeleteExternalRecordingAction } from "@/components/meet/external-recording-delete-action";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { useAuthStore } from "@/stores/auth.store";
import { BackToClassesLink } from "../back-to-classes-link";
import { canManageLiveRecording, RECORDING_ACTIVE_POLL_MS } from "../recording-state";
import { useLivestreamRecordings, useRecordingsCanManage } from "../use-livestream-recording";
import { Button } from "@/components/ui/button";
import { SessionAnalyticsReport } from "@/components/evaluations/session-analytics-report";
import { SessionPollsReport } from "@/components/evaluations/session-polls-report";
import { recordingPlaybackNote } from "@/components/meet/recording-playback-note";

/**
 * Xem lại bản ghi của một buổi live (contract C3). Trang riêng vì sau khi buổi kết thúc thì không vào phòng được nữa
 * (join trả lỗi), nhưng bản ghi vẫn phải xem được. Quyền xem do backend xét (GV, thành viên lớp; người lạ 403).
 * GV/quản trị còn thêm được bản ghi từ link ngoài và lưu link ngoài về hệ thống; backend vẫn xét quyền quản lý phiên.
 * Trang lớp của GV và "Xem bản ghi" ở lịch dạy đều dẫn về đây.
 */
export default function SessionRecordingsPage() {
  const params = useParams();
  const sessionId = String(params.roomName ?? "");
  const activeRole = useAuthStore((s) => s.activeRole);
  const roles = useAuthStore((s) => s.roles);
  // Backend trả `can_manage` theo đúng phiên này (GV lớp khác không thấy công cụ); backend cũ thì xét theo vai trò.
  const backendCanManage = useRecordingsCanManage(sessionId);
  const mayManage =
    backendCanManage ?? canManageLiveRecording(false, mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole);
  // GV đang chờ lưu link về hệ thống thì poll dày để thấy lúc xong (chỉ ảnh hưởng nhịp tải lại, không lộ công cụ).
  const recordings = useLivestreamRecordings(sessionId, mayManage ? { activePollMs: RECORDING_ACTIVE_POLL_MS } : {});
  // Công cụ chỉ hiện khi danh sách đã tải THÀNH CÔNG: đang tải hoặc lỗi (vd. 403 của GV lớp khác) thì không có, vì
  // lúc đó chưa có `can_manage` và vai trò "giảng viên" không có nghĩa là quản lý được phiên này.
  const canManage = recordings.isSuccess && mayManage;
  const playbackNote = recordingPlaybackNote(recordings.data);
  const [reportOpen, setReportOpen] = useState(false);

  return (
    <div className="dark h-full overflow-y-auto bg-gray-950 px-4 py-8 text-gray-100">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="text-xl font-semibold">Bản ghi buổi học</h1>
        {playbackNote && <p className="mt-1 text-sm text-gray-400">{playbackNote}</p>}
        {canManage && (
          <div className="mt-6">
            <AddExternalRecordingForm sessionId={sessionId} />
          </div>
        )}
        <RecordingList
          query={recordings}
          className="mt-6"
          renderActions={
            canManage
              ? (rec) => (
                  <>
                    <ImportExternalRecordingAction sessionId={sessionId} rec={rec} />
                    <DeleteExternalRecordingAction sessionId={sessionId} rec={rec} />
                  </>
                )
              : undefined
          }
        />
        {canManage && (
          <div className="mt-8">
            <SessionPollsReport sessionId={sessionId} />
          </div>
        )}
        {recordings.isSuccess && !canManage && (
          <section aria-label="Báo cáo tập trung của bạn" className="mt-8">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={reportOpen}
              onClick={() => setReportOpen((v) => !v)}
            >
              {reportOpen ? "Thu gọn báo cáo tập trung" : "Xem báo cáo tập trung của bạn"}
            </Button>
            {reportOpen && (
              <div className="mt-4">
                <SessionAnalyticsReport scope={{ session_id: sessionId }} />
              </div>
            )}
          </section>
        )}
        <BackToClassesLink />
      </div>
    </div>
  );
}
