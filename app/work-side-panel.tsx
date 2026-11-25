"use client";

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { ModalPortal } from './modal-portal';

export function WorkSidePanel({ title, context, onClose, children, footer, busy = false }: {
  title: string; context?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; busy?: boolean;
}) {
  const id = useId();
  const panel = useRef<HTMLElement>(null);
  const latestClose = useRef(onClose);
  const latestBusy = useRef(busy);
  useEffect(() => { latestClose.current = onClose; latestBusy.current = busy; }, [onClose, busy]);
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => element.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button')?.focus());
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !latestBusy.current) { event.preventDefault(); latestClose.current(); }
      if (event.key !== 'Tab') return;
      const fields = [...element.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary')].filter(field => field.getClientRects().length > 0);
      const first = fields[0], last = fields.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keys);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('keydown', keys); document.body.style.overflow = overflow; requestAnimationFrame(() => opener?.isConnected && opener.focus()); };
  }, []);
  return <ModalPortal><div className="modal-layer wo-panel-layer" role="dialog" aria-modal="true" aria-labelledby={id}>
    <button type="button" className="drawer-backdrop" disabled={busy} onClick={onClose} aria-label="Fechar painel" />
    <aside className="wo-side-panel" ref={panel}>
      <header><div>{context && <p>{context}</p>}<h2 id={id}>{title}</h2></div><button type="button" disabled={busy} onClick={onClose} className="secondary-button" aria-label="Fechar painel"><X aria-hidden="true" /></button></header>
      <div className="wo-side-body">{children}</div>{footer && <footer>{footer}</footer>}
    </aside>
  </div></ModalPortal>;
}
