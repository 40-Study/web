"use client";

import { Button } from "@/components/ui/button";

interface AssignmentNotificationToastProps {
  title: string;
  onOpen: () => void;
  onDismiss: () => void;
}

/** Thông báo "Bài tập mới được giao" cho học sinh; rộng tối đa 500px nhưng luôn chừa lề 16px mỗi bên trên màn hẹp. */
export function AssignmentNotificationToast({ title, onOpen, onDismiss }: AssignmentNotificationToastProps) {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: '100px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        gap: '0.875rem',
        background: 'rgba(30,30,30,0.96)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(255,99,82,0.35)',
        borderRadius: '16px',
        padding: '0.875rem 1.25rem',
        boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
        width: 'min(500px, calc(100vw - 32px))',
        animation: 'slideUp 0.3s cubic-bezier(0.16,1,0.3,1)',
      }}
    >
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateX(-50%) translateY(20px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
      <div style={{
        width: '44px', height: '44px', borderRadius: '12px',
        background: 'rgba(255,99,82,0.15)', border: '1px solid rgba(255,99,82,0.25)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.25rem', flexShrink: 0,
      }}>📋</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#ff6352', marginBottom: '0.2rem' }}>
          Bài tập mới được giao
        </div>
        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
        <Button
          type="button"
          onClick={onOpen}
          className="h-auto rounded-[10px] bg-[#ff6352] px-4 py-[0.45rem] text-[0.8rem] font-semibold text-white hover:bg-[#ff6352]/90 dark:hover:bg-[#ff6352]/90"
        >
          Làm bài
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          title="Đóng thông báo"
          className="h-auto rounded-[10px] border-white/10 bg-transparent px-3 py-[0.45rem] text-[0.8rem] text-white/40 hover:bg-white/10 hover:text-white/70 dark:bg-transparent"
        >
          ✕
        </Button>
      </div>
    </div>
  );
}
