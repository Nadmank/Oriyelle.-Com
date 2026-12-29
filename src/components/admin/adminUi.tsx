import React from 'react';
import {AlertTriangle, Loader2, X} from 'lucide-react';
import type {AdminLang} from './adminI18n';

export type BadgeTone = 'neutral' | 'emerald' | 'amber' | 'crimson' | 'slate';

const TONE_MAP: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  crimson: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-900 text-white border-slate-900',
};

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap ${TONE_MAP[tone]}`}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (
    s === 'delivered' ||
    s === 'approved' ||
    s === 'active' ||
    s === 'available' ||
    s === 'paid' ||
    s === 'sent'
  ) {
    return 'emerald';
  }
  if (
    s === 'pending' ||
    s === 'confirmed' ||
    s === 'preparing' ||
    s === 'packed' ||
    s === 'out for delivery' ||
    s === 'handed to rider' ||
    s === 'limited' ||
    s === 'sending'
  ) {
    return 'amber';
  }
  if (
    s === 'cancelled' ||
    s === 'rejected' ||
    s === 'suspended' ||
    s === 'out of stock' ||
    s === 'failed'
  ) {
    return 'crimson';
  }
  return 'neutral';
}

export function MetricTile({
  label,
  value,
  sub,
  tone = 'default',
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'crimson';
  onClick?: () => void;
}) {
  const accent =
    tone === 'emerald'
      ? 'text-emerald-800'
      : tone === 'amber'
        ? 'text-amber-700'
        : tone === 'crimson'
          ? 'text-rose-700'
          : 'text-slate-900';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left bg-white border border-slate-200 rounded-lg px-4 py-3.5 transition-colors ${
        onClick ? 'hover:border-slate-300 hover:bg-slate-50/70 cursor-pointer' : ''
      }`}
    >
      <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide truncate">
        {label}
      </p>
      <p
        className={`mt-1 text-xl font-bold tracking-tight tabular-nums font-mono ${accent}`}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500 truncate">{sub}</p>}
    </Wrapper>
  );
}

export function SkeletonRows({rows = 5}: {rows?: number}) {
  return (
    <div className="divide-y divide-slate-100 bg-white border border-slate-200 rounded-lg overflow-hidden">
      {Array.from({length: rows}).map((_, idx) => (
        <div
          key={idx}
          className="h-11 px-4 flex items-center gap-4 animate-pulse"
        >
          <div className="h-3.5 w-24 bg-slate-200 rounded" />
          <div className="h-3.5 flex-1 bg-slate-100 rounded" />
          <div className="h-3.5 w-20 bg-slate-200 rounded" />
          <div className="h-5 w-16 bg-slate-100 rounded" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-6 py-12 text-center">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  loading = false,
  lang,
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  lang: AdminLang;
  onCancel: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                tone === 'danger'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
          {description}
        </p>
        {children && <div className="mt-3">{children}</div>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            {cancelLabel || (lang === 'bn' ? 'বাতিল' : 'Cancel')}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-800 hover:bg-emerald-900'
            }`}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Safely export tabular rows to CSV (mitigating spreadsheet formula injection).
 */
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  const escapeCell = (raw: string | number | null | undefined): string => {
    const str = raw === null || raw === undefined ? '' : String(raw);
    const sanitized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    const escaped = sanitized.replace(/"/g, '""');
    return `"${escaped}"`;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
