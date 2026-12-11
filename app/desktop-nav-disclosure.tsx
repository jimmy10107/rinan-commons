'use client';

import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

export function DesktopNavDisclosure({ label, active, children }: {
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  const panelId = useId();
  const group = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<'hover' | 'click' | null>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOnPointerDown(event: PointerEvent) {
      if (!group.current?.contains(event.target as Node)) setOpen(null);
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (group.current?.contains(document.activeElement)) trigger.current?.focus();
      setOpen(null);
    }

    document.addEventListener('pointerdown', dismissOnPointerDown);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOnPointerDown);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [open]);

  return <div ref={group} className="nav-group nav-disclosure"
    onPointerEnter={event => {
      if (event.pointerType === 'mouse') setOpen(current => current ?? 'hover');
    }}
    onPointerLeave={() => {
      if (!group.current?.contains(document.activeElement)) {
        setOpen(current => current === 'hover' ? null : current);
      }
    }}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
    }}
    onClick={event => {
      if ((event.target as Element).closest('a')) setOpen(null);
    }}
  >
    <button ref={trigger} type="button" className={active ? 'active' : undefined}
      aria-expanded={open !== null} aria-controls={panelId}
      onClick={() => setOpen(current => current === 'click' ? null : 'click')}
    >{label}<span className="nav-caret" aria-hidden="true">▾</span></button>
    <div id={panelId} className="nav-sub" hidden={open === null}>{children}</div>
  </div>;
}
