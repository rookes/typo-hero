/**
 * Presses on an element, with a mouse, a pen or a finger.
 *
 * Pointer events alone are not enough. When Chrome on Android takes a touch for a scroll, and then
 * misses the end of it, as when the app is left at that moment, it sends no pointer events for any
 * touch until the page is loaded again. Touch events and clicks still come, so a press that no
 * pointer event told of is taken from those.
 *
 * A press on a button or a link inside the element is that control's own, and is left alone.
 */
import type { Attachment } from "svelte/attachments";

/** Where a press is, or was when it ended. */
export interface Press {
  clientX: number;
  clientY: number;
  /** "mouse", "pen" or "touch". */
  pointerType: string;
  target: EventTarget | null;
  preventDefault(): void;
}

export interface PressHandlers {
  /** A press began. One that had not ended by then never will. */
  down(press: Press): void;
  move?(press: Press): void;
  /** It ended, or the browser took it for something of its own, so nothing was meant by it. */
  up?(canceled: boolean): void;
  /** A mouse moves over the element with no button down. */
  hover?(press: Press): void;
}

/** A pointer event and the touch event for the same touch come this close together, at most. */
const SAME_MS = 60;
/** A click this soon after a press belongs to it. */
const CLICK_MS = 600;

export function presses(on: PressHandlers): Attachment<HTMLElement> {
  return (node) => {
    /** On a control inside the element. The element may itself be in one. */
    const isOwn = ({ target }: Event) => {
      const control = (target as Element | null)?.closest?.("button, a, input");
      return !!control && control !== node && node.contains(control);
    };
    /** What tells of the press that is held, if one is. */
    let held: { by: "pointer" | "touch"; id: number } | null = null;
    /** When a pointer event last told of a touch, and when anything last happened to a press. */
    let told = -Infinity;
    let last = -Infinity;

    function end(canceled: boolean) {
      held = null;
      last = performance.now();
      on.up?.(canceled);
    }

    const isHeld = (event: PointerEvent) => held?.by === "pointer" && held.id === event.pointerId;
    function pointerdown(event: PointerEvent) {
      if (isOwn(event)) return;
      const isTouch = event.pointerType === "touch";
      if (isTouch) told = performance.now();
      // A second finger waits for the first.
      if (event.button !== 0 || (held && !event.isPrimary)) return;
      held = { by: "pointer", id: event.pointerId };
      last = performance.now();
      on.down(event);
      if (!on.move) return;
      try {
        node.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is gone already.
        end(false);
      }
    }
    function pointermove(event: PointerEvent) {
      if (isHeld(event)) on.move?.(event);
      else if (!held && event.pointerType === "mouse") on.hover?.(event);
    }
    function pointerend(event: PointerEvent) {
      if (isHeld(event)) end(event.type === "pointercancel");
    }

    const pressOf = (event: TouchEvent, { clientX, clientY }: Touch): Press => ({
      ...{ clientX, clientY, pointerType: "touch", target: event.target },
      preventDefault: () => event.preventDefault(),
    });
    /** The held touch, if this event is about it. */
    const heldIn = (event: TouchEvent) =>
      held?.by === "touch"
        ? [...event.changedTouches].find((touch) => touch.identifier === held!.id)
        : undefined;
    function touchstart(event: TouchEvent) {
      if (isOwn(event)) return;
      const touch = event.changedTouches[0];
      if (!touch || performance.now() - told < SAME_MS) return;
      // The browser may still count a finger that is long gone, so the newest touch is the one.
      held = { by: "touch", id: touch.identifier };
      last = performance.now();
      on.down(pressOf(event, touch));
    }
    function touchmove(event: TouchEvent) {
      const touch = heldIn(event);
      if (touch) on.move?.(pressOf(event, touch));
    }
    function touchend(event: TouchEvent) {
      if (heldIn(event)) end(event.type === "touchcancel");
    }

    function click(event: MouseEvent) {
      // One made by the keyboard or a screen reader has no place of its own.
      if (isOwn(event) || !event.detail || held || performance.now() - last < CLICK_MS) return;
      on.down({
        ...{ clientX: event.clientX, clientY: event.clientY, target: event.target },
        pointerType: (event as Partial<PointerEvent>).pointerType || "touch",
        preventDefault: () => event.preventDefault(),
      });
      end(false);
    }

    /** Nothing is held any more: the page was left, or turned, and may never hear of the end. */
    const drop = () => held && end(false);

    const listeners = new AbortController();
    const { signal } = listeners;
    const { defaultView: view } = node.ownerDocument;
    node.addEventListener("pointerdown", pointerdown, { signal });
    node.addEventListener("pointermove", pointermove, { signal });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      node.addEventListener(type, pointerend, { signal });
    node.addEventListener("touchstart", touchstart, { signal, passive: false });
    node.addEventListener("touchmove", touchmove, { signal, passive: true });
    for (const type of ["touchend", "touchcancel"] as const)
      node.addEventListener(type, touchend, { signal });
    node.addEventListener("click", click, { signal });
    for (const type of ["blur", "resize"] as const) view?.addEventListener(type, drop, { signal });
    node.ownerDocument.addEventListener("visibilitychange", drop, { signal });
    return () => listeners.abort();
  };
}
