import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { router, usePage } from '@inertiajs/react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react';

export function AnimatedNumber({ value, format = number => Math.round(number).toLocaleString('en-IN'), prefix = '', suffix = '' }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const target = Number(value) || 0;
    if (reduced) {
      if (ref.current) ref.current.textContent = prefix + format(target) + suffix;
      return;
    }
    const controls = animate(0, target, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: latest => { if (ref.current) ref.current.textContent = prefix + format(latest) + suffix; },
    });
    return () => controls.stop();
  }, [value, reduced, format, prefix, suffix]);
  return <span ref={ref}>{prefix + format(Number(value) || 0) + suffix}</span>;
}

export function PageHeader({ title, subtitle, actions, eyebrow }) {
  return (
    <div className="adm-page-head">
      <div>
        {eyebrow && <p className="adm-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {subtitle && <p className="adm-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="adm-page-actions">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone = 'gold', hint, format, delay = 0, small }) {
  return (
    <motion.div
      className={'adm-stat tone-' + tone + (small ? ' small' : '')}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(delay, 0.5) }}
    >
      <div className="adm-stat-icon">{Icon && <Icon size={20} />}</div>
      <div className="adm-stat-copy">
        <span>{label}</span>
        <strong><AnimatedNumber value={value} format={format} /></strong>
        {hint && <small>{hint}</small>}
      </div>
    </motion.div>
  );
}

export function Badge({ children, tone = 'grey', dot }) {
  return <span className={'adm-badge tone-' + tone}>{dot && <i />}{children}</span>;
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="adm-empty">
      {Icon && <span className="adm-empty-icon"><Icon size={26} /></span>}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ rows = 5, className = '' }) {
  return (
    <div className={'adm-skeleton ' + className} aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="adm-skeleton-row" style={{ animationDelay: index * 70 + 'ms' }}>
          <span /><span /><span /><span />
        </div>
      ))}
    </div>
  );
}

export function Spinner({ size = 16 }) {
  return <Loader2 size={size} className="adm-spin" />;
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', closeLabel = 'Close' }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = event => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="adm-modal-root">
          <motion.div className="adm-modal-shade" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={event => event.target === event.currentTarget && onClose?.()} />
          <motion.div className={'adm-modal size-' + size} role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }}>
            <header className="adm-modal-head">
              <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
              <button type="button" className="adm-icon-btn" onClick={onClose} aria-label={closeLabel}><X size={18} /></button>
            </header>
            <div className="adm-modal-body">{children}</div>
            {footer && <footer className="adm-modal-foot">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title = 'Are you sure?', text, confirmLabel = 'Confirm', danger = true, busy }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<>
        <button type="button" className="adm-btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className={'adm-btn ' + (danger ? 'danger' : 'primary')} onClick={onConfirm} disabled={busy}>
          {busy ? <Spinner /> : <CheckCircle2 size={16} />}{confirmLabel}
        </button>
      </>}>
      <p className="adm-confirm-text">{text}</p>
    </Modal>
  );
}

export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <label className={'adm-field ' + className}>
      <span className="adm-field-label">{label}{required && <em>*</em>}</span>
      {children}
      {hint && !error && <small className="adm-field-hint">{hint}</small>}
      {error && <small className="adm-field-error" role="alert">{error}</small>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="adm-toggle-row">
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <button type="button" role="switch" aria-checked={checked} className={'adm-switch' + (checked ? ' on' : '')} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </label>
  );
}

export function Pagination({ page, pages, total, params = {} }) {
  const { url } = usePage();
  if (pages <= 1) return <div className="adm-table-foot"><span>{total} record{total === 1 ? '' : 's'}</span></div>;
  const go = next => {
    const query = new URLSearchParams(Object.entries({ ...params, page: next }).filter(([, value]) => value !== '' && value != null));
    router.get(url.split('?')[0], Object.fromEntries(query), { preserveState: true, preserveScroll: true });
  };
  const numbers = [];
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  for (let index = start; index <= Math.min(pages, start + 4); index += 1) numbers.push(index);
  return (
    <div className="adm-table-foot">
      <span>{total} record{total === 1 ? '' : 's'} · Page {page} of {pages}</span>
      <div className="adm-pager">
        <button type="button" className="adm-icon-btn" disabled={page <= 1} onClick={() => go(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
        {numbers.map(number => <button key={number} type="button" className={'adm-page-num' + (number === page ? ' active' : '')} onClick={() => go(number)}>{number}</button>)}
        <button type="button" className="adm-icon-btn" disabled={page >= pages} onClick={() => go(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
      </div>
    </div>
  );
}

const rangeOptions = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['custom', 'Custom']];

export function DateRangeFilter({ range, params = {} }) {
  const { url } = usePage();
  const [custom, setCustom] = useState({ from: range.from, to: range.to });
  const [showCustom, setShowCustom] = useState(range.range === 'custom');
  const apply = next => {
    const query = new URLSearchParams(Object.entries({ ...params, ...next }).filter(([, value]) => value !== '' && value != null));
    router.get(url.split('?')[0], Object.fromEntries(query), { preserveState: true, preserveScroll: true });
  };
  return (
    <div className="adm-range">
      <CalendarDays size={16} />
      <div className="adm-range-buttons">
        {rangeOptions.filter(([value]) => value !== 'custom').map(([value, label]) => (
          <button key={value} type="button" className={range.range === value ? 'active' : ''}
            onClick={() => { setShowCustom(false); apply({ range: value, from: '', to: '' }); }}>{label}</button>
        ))}
        <button type="button" className={range.range === 'custom' ? 'active' : ''} onClick={() => setShowCustom(value => !value)}>Custom</button>
      </div>
      <AnimatePresence>
        {showCustom && (
          <motion.div className="adm-range-custom" initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0, width: 0 }}>
            <input type="date" value={custom.from} max={custom.to} onChange={event => setCustom({ ...custom, from: event.target.value })} aria-label="From date" />
            <span>to</span>
            <input type="date" value={custom.to} min={custom.from} onChange={event => setCustom({ ...custom, to: event.target.value })} aria-label="To date" />
            <button type="button" className="adm-btn tiny primary" onClick={() => apply({ range: 'custom', ...custom })}>Apply</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', onSearch, loading }) {
  const id = useId();
  return (
    <form className="adm-search" onSubmit={event => { event.preventDefault(); onSearch?.(); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.4-3.4" />
      </svg>
      <input id={id} type="search" value={value} placeholder={placeholder} aria-label={placeholder}
        onChange={event => onChange(event.target.value)} />
      {loading && <Spinner />}
    </form>
  );
}

export function TableShell({ children, className = '' }) {
  return <div className={'adm-table-wrap ' + className}><table className="adm-table">{children}</table></div>;
}

export function ProgressBar({ value, tone = 'gold' }) {
  return <div className={'adm-progress tone-' + tone}><span style={{ width: Math.max(0, Math.min(100, value)) + '%' }} /></div>;
}
