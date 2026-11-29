import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';

interface DragOptions {
  root: RefObject<HTMLElement | null>;
  enabled: boolean;
  context: string;
  onDrop: (id: number) => void;
  onReturn: () => void;
}
interface Lift {
  id: number; pointer: number; source: HTMLButtonElement;
  x: number; y: number; lifted: boolean; ghost: HTMLButtonElement | null;
  target: HTMLElement | null;
}

/** Pointer capture works with touch, mouse and pen; click remains the keyboard/tap path.
 * Moving a card only updates its transform, never React state or the Quran board. */
export function usePuzzleDrag(options: DragOptions) {
  const latest = useRef(options); latest.current = options;
  const lift = useRef<Lift | null>(null);
  const suppressClick = useRef<HTMLButtonElement | null>(null);
  const returns = useRef(new Map<HTMLElement, ReturnType<typeof setTimeout>>());

  function clearReturns() {
    for (const [ghost, timer] of returns.current) { clearTimeout(timer); ghost.remove(); }
    returns.current.clear();
  }
  function clear(returnCard = false) {
    const active = lift.current;
    lift.current = null;
    if (!active) return;
    active.source.removeAttribute('data-lifted');
    active.target?.removeAttribute('data-drag-over');
    latest.current.root.current?.removeAttribute('data-puzzle-dragging');
    if (active.source.hasPointerCapture?.(active.pointer)) active.source.releasePointerCapture(active.pointer);
    const ghost = active.ghost;
    if (!ghost) return;
    if (returnCard && active.source.isConnected && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const rect = active.source.getBoundingClientRect();
      ghost.style.transition = 'transform 160ms ease-out, opacity 160ms ease-out';
      ghost.style.transform = `translate3d(${rect.left}px,${rect.top}px,0) scale(.96)`;
      ghost.style.opacity = '0';
      const timer = setTimeout(() => { ghost.remove(); returns.current.delete(ghost); }, 180);
      returns.current.set(ghost, timer);
    } else ghost.remove();
  }
  function overTarget(x: number, y: number) {
    const target = latest.current.root.current?.querySelector<HTMLElement>('[data-puzzle-drop-target="true"]');
    if (!target) return null;
    const rect = target.getBoundingClientRect();
    const paper = target.closest('[data-puzzle-paper]')?.getBoundingClientRect();
    // The generous hit area still belongs to the visible board, never the tray/header.
    if (!paper || x < paper.left || x > paper.right || y < paper.top || y > paper.bottom) return null;
    return x >= rect.left - 12 && x <= rect.right + 12 && y >= rect.top - 10 && y <= rect.bottom + 10 ? target : null;
  }
  useLayoutEffect(() => { if (lift.current?.lifted) suppressClick.current = lift.current.source; clear(); clearReturns(); }, [options.context, options.enabled]);
  useEffect(() => {
    const cancel = () => { if (lift.current?.lifted) suppressClick.current = lift.current.source; clear(); };
    const hidden = () => { if (document.hidden) cancel(); };
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancel();
      window.removeEventListener('blur', cancel);
      window.removeEventListener('resize', cancel);
      document.removeEventListener('visibilitychange', hidden);
      clearReturns();
    };
  }, []);
  return {
    bind(id: number) {
      return {
        draggable: false,
        onDragStart: (event: React.DragEvent) => event.preventDefault(),
        onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
        onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
          if (!latest.current.enabled || event.currentTarget.disabled || !event.isPrimary || event.button !== 0 || lift.current) return;
          clearReturns();
          suppressClick.current = null;
          lift.current = { id, pointer: event.pointerId, source: event.currentTarget, x: event.clientX, y: event.clientY, lifted: false, ghost: null, target: null };
          event.currentTarget.setPointerCapture(event.pointerId);
        },
        onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
          const active = lift.current;
          if (!active || active.pointer !== event.pointerId || !latest.current.enabled) return;
          if (!active.lifted) {
            if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 8) return;
            active.lifted = true;
            latest.current.root.current?.setAttribute('data-puzzle-dragging', 'true');
            latest.current.root.current?.querySelector<HTMLElement>('[data-puzzle-drop-target="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
            const rect = active.source.getBoundingClientRect();
            const ghost = active.source.cloneNode(true) as HTMLButtonElement;
            ghost.classList.add('puzzle-drag-ghost');
            ghost.removeAttribute('data-puzzle-choice'); ghost.removeAttribute('id');
            ghost.setAttribute('aria-hidden', 'true'); ghost.tabIndex = -1;
            ghost.style.width = `${Math.min(rect.width, 360, innerWidth - 24)}px`;
            ghost.style.minHeight = `${rect.height}px`;
            document.body.appendChild(ghost);
            active.ghost = ghost;
            active.source.setAttribute('data-lifted', 'true');
          }
          event.preventDefault();
          const ghost = active.ghost!;
          const x = Math.max(4, Math.min(innerWidth - ghost.offsetWidth - 4, event.clientX - ghost.offsetWidth / 2));
          const y = Math.max(4, event.clientY - ghost.offsetHeight - 14);
          ghost.style.transform = `translate3d(${x}px,${y}px,0) rotate(-3deg)`;
          const target = overTarget(event.clientX, event.clientY);
          if (active.target !== target) { active.target?.removeAttribute('data-drag-over'); target?.setAttribute('data-drag-over','true'); active.target = target; }
        },
        onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
          const active = lift.current;
          if (!active || active.pointer !== event.pointerId) return;
          const dropped = active.lifted && latest.current.enabled && !!overTarget(event.clientX, event.clientY);
          if (active.lifted) { event.preventDefault(); suppressClick.current = active.source; }
          clear(active.lifted && !dropped);
          if (dropped) latest.current.onDrop(active.id);
          else if (active.lifted) latest.current.onReturn();
        },
        onPointerCancel(event: ReactPointerEvent<HTMLButtonElement>) { if (lift.current?.pointer !== event.pointerId) return; if (lift.current?.lifted) suppressClick.current = lift.current.source; clear(true); },
        onLostPointerCapture(event: ReactPointerEvent<HTMLButtonElement>) { if (lift.current?.pointer === event.pointerId) clear(); },
        onClick(event: ReactMouseEvent<HTMLButtonElement>) {
          if (suppressClick.current === event.currentTarget && event.detail > 0) { suppressClick.current = null; event.preventDefault(); return; }
          if (latest.current.enabled) latest.current.onDrop(id);
        },
      };
    },
  };
}
