import React, { useEffect, useRef } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';

const SURFACE_CLASSES = {
  white: 'bg-[#FFFFFF] border border-[#D9E4E2] text-[#0B3B36]',
  cream: 'bg-[#FDF7E2] border border-[#D9E4E2] text-[#0B3B36]',
  mint: 'bg-[#E9F7F5] border border-[#D9E4E2] text-[#0B3B36]',
  blush: 'bg-[#FDF2EE] border border-[#D9E4E2] text-[#0B3B36]',
  teal: 'bg-[#0E6B62] border border-[#0B3B36] text-[#FFFFFF] dark-surface',
};

const SHADOW_CLASSES = {
  none: '',
  teal: 'shadow-offset-teal',
  coral: 'shadow-offset-coral',
  mint: 'shadow-offset-mint',
  yellow: 'shadow-offset-yellow',
};

export function Card({ surface = 'white', shadow = 'none', className = '', children, ...props }) {
  return (
    <div
      className={`rounded-[6px] ${SURFACE_CLASSES[surface] || SURFACE_CLASSES.white} ${SHADOW_CLASSES[shadow] || ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

const BADGE_STYLES = {
  // Task statuses
  Pending: 'bg-[#FDF7E2] text-[#0B3B36] border-[#D9E4E2]',
  'In Progress': 'bg-[#E9F7F5] text-[#0E6B62] border-[#26C2B3]',
  Blocked: 'bg-[#FDF2EE] text-[#9E2A22] border-[#FF7F73]',
  Completed: 'bg-[#0E6B62] text-[#FFFFFF] border-[#0E6B62]',

  // Priorities & Severities
  Low: 'bg-[#E9F7F5] text-[#4F6865] border-[#D9E4E2]',
  Medium: 'bg-[#FDF7E2] text-[#0B3B36] border-[#FFCE32]',
  High: 'bg-[#FDF2EE] text-[#9E2A22] border-[#FF7F73]',
  Urgent: 'bg-[#FF7F73] text-[#0B3B36] border-[#0B3B36] font-bold',
  Critical: 'bg-[#FF7F73] text-[#0B3B36] border-[#0B3B36] font-bold',

  // Workloads
  Available: 'bg-[#E9F7F5] text-[#0E6B62] border-[#26C2B3]',
  Optimal: 'bg-[#E9F7F5] text-[#0B3B36] border-[#0E6B62]',
  Manageable: 'bg-[#E9F7F5] text-[#0E6B62] border-[#26C2B3]',
  Busy: 'bg-[#FDF7E2] text-[#0B3B36] border-[#FFCE32]',
  Heavy: 'bg-[#FDF2EE] text-[#9E2A22] border-[#FF7F73]',
  Overloaded: 'bg-[#FF7F73] text-[#0B3B36] border-[#0B3B36] font-bold',

  // Report status
  Open: 'bg-[#FDF2EE] text-[#9E2A22] border-[#FF7F73]',
  Acknowledged: 'bg-[#FDF7E2] text-[#0B3B36] border-[#FFCE32]',
  Resolved: 'bg-[#E9F7F5] text-[#0E6B62] border-[#26C2B3]',
};

export function StatusBadge({ value, className = '' }) {
  const style = BADGE_STYLES[value] || 'bg-[#E9F7F5] text-[#0B3B36] border-[#D9E4E2]';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-xs font-semibold border whitespace-nowrap ${style} ${className}`}
    >
      {value}
    </span>
  );
}

export function WorkloadBar({ pct, label = 'Workload utilization' }) {
  const clamped = Math.min(100, Math.max(0, pct));
  let fillColor = 'bg-[#26C2B3]';
  if (pct > 100) fillColor = 'bg-[#FF7F73]';
  else if (pct >= 80) fillColor = 'bg-[#FFCE32]';
  else if (pct >= 45) fillColor = 'bg-[#0E6B62]';

  return (
    <div className="w-full">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={150}
        className="h-2.5 w-full rounded-[4px] bg-[#E9F7F5] border border-[#D9E4E2] overflow-hidden"
      >
        <div
          className={`h-full transition-all duration-300 ${fillColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function StatTile({ label, value, subtext, icon: Icon, surface = 'white', shadow = 'none' }) {
  const isDark = surface === 'teal';
  return (
    <Card surface={surface} shadow={shadow} className="p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className={`section-label ${isDark ? '!text-[#E9F7F5]' : ''}`}>{label}</span>
        {Icon && (
          <span
            className={`p-2 rounded-[5px] ${
              isDark ? 'bg-[#0B3B36] text-[#FFCE32]' : 'bg-[#E9F7F5] text-[#0E6B62]'
            }`}
            aria-hidden="true"
          >
            <Icon size={18} strokeWidth={1.5} />
          </span>
        )}
      </div>
      <div>
        <div className={`font-heading text-3xl font-bold ${isDark ? 'text-[#FFFFFF]' : 'text-[#0B3B36]'}`}>
          {value}
        </div>
        {subtext && (
          <p className={`text-xs mt-1 ${isDark ? 'text-[#E9F7F5]' : 'text-[#4F6865]'}`}>{subtext}</p>
        )}
      </div>
    </Card>
  );
}

export function AlertBanner({ type = 'error', message, onDismiss }) {
  if (!message) return null;
  const isError = type === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`flex items-start justify-between gap-3 rounded-[5px] border px-4 py-3 text-sm ${
        isError
          ? 'bg-[#FDF2EE] border-[#FF7F73] text-[#0B3B36]'
          : 'bg-[#E9F7F5] border-[#26C2B3] text-[#0B3B36]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle size={18} strokeWidth={1.5} className="text-[#9E2A22] shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <CheckCircle2 size={18} strokeWidth={1.5} className="text-[#0E6B62] shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="text-[#4F6865] hover:text-[#0B3B36] p-0.5 rounded"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}

export function Modal({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevActive = document.activeElement;
    closeBtnRef.current?.focus();

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B3B36]/55 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto bg-[#FFFFFF] border-2 border-[#0B3B36] rounded-[6px] shadow-offset-teal p-6`}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#D9E4E2]">
          <div>
            <h2 id="modal-title" className="font-heading text-xl font-bold text-[#0B3B36]">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-[#4F6865] mt-1">{subtitle}</p>}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-[5px] border border-[#D9E4E2] text-[#0B3B36] hover:bg-[#E9F7F5]"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="pt-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Card surface="cream" className="p-8 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="w-11 h-11 rounded-[6px] bg-[#FFFFFF] border border-[#D9E4E2] flex items-center justify-center text-[#0E6B62]">
          <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
        </div>
      )}
      <h3 className="font-heading text-lg text-[#0B3B36]">{title}</h3>
      <p className="text-sm text-[#4F6865] max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}
