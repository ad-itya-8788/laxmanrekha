import React, { useId, useRef } from 'react';

export default function MenuDrawer({ label, triggerClass = 'menu-trigger', trigger, children }) {
  const dialog = useRef(null);
  const triggerRef = useRef(null);
  const id = useId();
  const close = () => dialog.current?.close();
  return <>
    <button ref={triggerRef} type="button" className={triggerClass} aria-label={'Open ' + label.toLowerCase()}
      aria-haspopup="dialog" aria-controls={id} onClick={() => dialog.current.showModal()}>
      {trigger || <><span aria-hidden="true">☰</span> Menu</>}
    </button>
    <dialog ref={dialog} id={id} className="menu-drawer" aria-label={label}
      onClose={() => triggerRef.current?.focus({ preventScroll: true })}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="drawer-content">
        <div className="drawer-heading"><strong>{label}</strong><button type="button" onClick={close} aria-label="Close menu">×</button></div>
        <nav aria-label={label}>{children(close)}</nav>
      </div>
    </dialog>
  </>;
}
