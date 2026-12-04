"use client";

import { formatVnDateTime } from "@/lib/vn-datetime";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface StudentAssignmentItem {
  assignment_id: string;
  title: string;
  language?: string[];
  difficulty?: string;
  start_time?: string;
  end_time?: string;
}

interface StudentAssignmentListModalProps {
  assignments: StudentAssignmentItem[];
  submittedIds: Set<string>;
  onClose: () => void;
  onOpen: (assignment: StudentAssignmentItem) => void;
}

/** Danh sách "Bài tập của tôi" của học sinh trong phòng học; rộng tối đa 420px, co lại vừa màn hẹp. */
export function StudentAssignmentListModal({ assignments, submittedIds, onClose, onOpen }: StudentAssignmentListModalProps) {
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="dark max-h-[600px] w-[min(420px,calc(100vw-32px))] max-w-none overflow-hidden rounded-2xl border border-white/5 bg-[#0a0a0a] shadow-[0_25px_80px_rgba(0,0,0,0.7)]"
      >
        <div className="-m-6 overflow-hidden">
          {/* Header */}
          <div style={{
            padding: '20px 20px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '14px' }}>
              <DialogTitle style={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#fff',
                margin: 0,
                lineHeight: 1.4,
              }}>
                Tiếp tục hành trình<br />lập trình của bạn.
              </DialogTitle>
              <DialogDescription className="sr-only">Danh sách bài tập giáo viên đã giao trong buổi học.</DialogDescription>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Đóng danh sách bài tập"
                title="Đóng danh sách bài tập"
                className="h-auto w-auto rounded-[10px] bg-white/[0.06] p-2 text-[#888] hover:bg-white/10 hover:text-white"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </Button>
            </div>
            {/* Search bar */}
            <div style={{
              display: 'flex',
              gap: '8px',
            }}>
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                background: '#111',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '10px',
                padding: '10px 12px',
              }}>
                <svg className="shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                </svg>
                <Input
                  type="text"
                  placeholder="Tìm kiếm bài tập..."
                  aria-label="Tìm kiếm bài tập"
                  className="h-auto border-0 bg-transparent p-0 text-xs text-white shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Bộ lọc bài tập"
                className="h-auto w-auto rounded-[10px] border-white/[0.08] bg-[#111] px-3 py-2.5 text-[#666] hover:bg-[#161616]"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="16" y2="12"/><line x1="4" y1="18" x2="12" y2="18"/>
                </svg>
              </Button>
            </div>
          </div>

      {/* List */}
      <div style={{ padding: '16px', maxHeight: '420px', overflowY: 'auto' }}>
        {assignments.length === 0 ? (
          <div style={{
            padding: '50px 20px',
            textAlign: 'center',
          }}>
            {/* Decorative graphics */}
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '12px',
              marginBottom: '24px',
            }}>
              <div style={{
                width: '70px',
                height: '50px',
                background: 'rgba(255,255,255,0.04)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <div style={{ width: '30px', height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px' }} />
              </div>
              <div style={{
                width: '70px',
                height: '50px',
                background: 'rgba(255,142,128,0.1)',
                borderRadius: '10px',
                border: '1px solid rgba(255,142,128,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff8e80" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2"/>
                  <path d="M9 12l2 2 4-4"/>
                </svg>
              </div>
            </div>
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '12px',
              marginBottom: '28px',
            }}>
              <div style={{
                width: '70px',
                height: '50px',
                background: 'rgba(255,255,255,0.04)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
                </svg>
              </div>
              <div style={{
                width: '70px',
                height: '50px',
                background: 'rgba(255,255,255,0.04)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2">
                  <path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>
                </svg>
              </div>
            </div>
            <h3 style={{
              fontSize: '17px',
              fontWeight: 700,
              color: '#fff',
              margin: '0 0 8px',
              fontStyle: 'italic',
            }}>
              Bạn chưa có bài tập nào
            </h3>
            <p style={{
              fontSize: '13px',
              color: '#666',
              margin: 0,
              lineHeight: 1.5,
            }}>
              Khi giáo viên giao bài tập, chúng sẽ xuất hiện ở đây.<br />
              Hãy tập trung học tập và sẵn sàng cho những thử thách mới!
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {assignments.map((assignment, index) => {
              const difficultyConfig = {
                easy: { label: 'EASY', color: '#4ade80', bg: 'rgba(74,222,128,0.15)' },
                medium: { label: 'MEDIUM', color: '#fbbf24', bg: 'rgba(251,191,36,0.15)' },
                hard: { label: 'HARD', color: '#f87171', bg: 'rgba(248,113,113,0.15)' },
              };
              const diff = difficultyConfig[assignment.difficulty as keyof typeof difficultyConfig] || difficultyConfig.medium;

              return (
                <div
                  key={assignment.assignment_id}
                  onClick={() => onOpen(assignment)}
                  style={{
                    background: '#0f0f0f',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '14px',
                    padding: '16px 18px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#161616';
                    e.currentTarget.style.borderColor = 'rgba(56,189,248,0.3)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#0f0f0f';
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {/* Tags & Difficulty */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                    {assignment.language && assignment.language.length > 0 && (
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: '4px',
                        background: 'rgba(56,189,248,0.15)',
                        color: '#38bdf8',
                        letterSpacing: '0.3px',
                        textTransform: 'uppercase',
                      }}>
                        {assignment.language[0]}
                      </span>
                    )}
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '4px',
                      background: diff.bg,
                      color: diff.color,
                      letterSpacing: '0.3px',
                    }}>
                      {diff.label}
                    </span>
                  </div>

                  {/* Title */}
                  <h4 style={{
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#fff',
                    margin: '0 0 10px',
                    lineHeight: 1.4,
                  }}>
                    {assignment.title}
                  </h4>

                  {/* Time Info */}
                  {assignment.end_time && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      marginBottom: '12px',
                      fontSize: '11px',
                      color: 'rgba(255,255,255,0.5)',
                    }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10"/>
                        <polyline points="12 6 12 12 16 14"/>
                      </svg>
                      <span className="whitespace-nowrap">
                        Hạn nộp: {formatVnDateTime(assignment.end_time)}
                      </span>
                    </div>
                  )}

                  {/* Action Button */}
                  {submittedIds.has(assignment.assignment_id) ? (
                    <div
                      style={{
                        width: '100%',
                        padding: '11px',
                        background: 'rgba(0,200,100,0.1)',
                        border: '1px solid rgba(0,200,100,0.2)',
                        borderRadius: '8px',
                        color: '#00c864',
                        fontSize: '12px',
                        fontWeight: 600,
                        textAlign: 'center',
                        letterSpacing: '0.3px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      ĐÃ NỘP
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-auto w-full rounded-lg border-white/10 bg-white/5 p-[11px] text-xs font-semibold tracking-[0.3px] text-white hover:border-sky-400/30 hover:bg-sky-400/10 hover:text-sky-400"
                    >
                      BẮT ĐẦU NGAY
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
