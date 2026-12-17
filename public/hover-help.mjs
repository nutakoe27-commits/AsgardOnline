const HOVER_DELAY_MS = 1500;
const TOUCH_HOLD_MS = 800;

// One tooltip for the page, including controls added by a later game update.
export function installHelp(describe, extra = '', {
  hoverDelay = HOVER_DELAY_MS, focusDelay = hoverDelay, touchDelay = TOUCH_HOLD_MS, focusVisible = false,
} = {}) {
  const selector = [
    'button',
    'a[href]',
    'input',
    'select',
    'summary',
    '[data-help]',
    '[data-rule]',
    '[data-stat]',
    extra
  ]
    .filter(Boolean)
    .join(',');
  const tip = document.createElement('aside');
  tip.id = 'game-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  const heading = document.createElement('strong'),
    body = document.createElement('span');
  tip.append(heading, body);
  document.body.append(tip);
  let anchor,
    point,
    source,
    timer,
    hideTimer,
    press,
    swallow,
    keyboard = false,
    previousTitle,
    signature;
  const touches = new Set();
  const targetAt = (el) => el instanceof Element && !tip.contains(el) && el.closest(selector);
  function clearAnchor() {
    if (!anchor) return;
    const ids = (anchor.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== tip.id);
    if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' '));
    else anchor.removeAttribute('aria-describedby');
    if (previousTitle != null && !anchor.hasAttribute('title')) anchor.title = previousTitle;
    previousTitle = null;
  }
  function close() {
    clearTimeout(timer);
    clearTimeout(hideTimer);
    hideTimer = null;
    clearAnchor();
    anchor = source = null;
    tip.hidden = true;
  }
  function position() {
    const r = anchor.getBoundingClientRect();
    const ref =
      point && anchor.matches('canvas,#board')
        ? { left: point.x, right: point.x, top: point.y, bottom: point.y }
        : r;
    const width = tip.offsetWidth,
      height = tip.offsetHeight,
      gap = 7;
    const x = Math.min(innerWidth - width - gap, Math.max(gap, (ref.left + ref.right - width) / 2));
    const y = ref.bottom + gap + height <= innerHeight - gap ? ref.bottom + gap : ref.top - height - gap;
    tip.style.left = Math.max(gap, x) + 'px';
    tip.style.top = Math.max(gap, Math.min(innerHeight - height - gap, y)) + 'px';
  }
  function show() {
    if (!anchor?.isConnected) return close();
    const hint = describe(anchor, point);
    if (!hint?.text) return close();
    const host = anchor.closest('dialog[open]') || document.body;
    if (tip.parentElement !== host) host.append(tip);
    const name = hint.name || anchor.getAttribute('aria-label') || previousTitle || '';
    if (heading.textContent !== name) heading.textContent = name;
    heading.hidden = !heading.textContent;
    if (body.textContent !== hint.text) body.textContent = hint.text;
    const ids = new Set((anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    ids.add(tip.id);
    anchor.setAttribute('aria-describedby', [...ids].join(' '));
    tip.hidden = false;
    position();
  }
  function key(el) {
    const scope = el.parentElement?.closest('[id]')?.id;
    const label = Object.keys(el.dataset).length
      ? ''
      : el.getAttribute('aria-label') || (el.matches('.line') ? el.firstElementChild?.textContent : '');
    return JSON.stringify([scope, el.id, el.tagName, el.dataset, label]);
  }
  function bind(el) {
    anchor = el;
    previousTitle = el.getAttribute('title');
    if (previousTitle != null) el.removeAttribute('title');
  }
  function openAfterPause() {
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        if (point && targetAt(document.elementFromPoint(point.x, point.y)) !== anchor) return dismiss();
        show();
        if (source === 'touch' && press && !tip.hidden) swallow = { id: press.id, el: anchor };
      },
      source === 'touch' ? touchDelay : source === 'focus' ? focusDelay : hoverDelay
    );
  }
  function enter(el, p, how) {
    if (source === 'click' && how === 'hover') return;
    if (!el || el.hasAttribute('data-click-help')) return close();
    clearTimeout(hideTimer);
    hideTimer = null;
    if (anchor === el && source === how) {
      if (!p || (point?.x === p.x && point?.y === p.y)) return;
      point = p;
      if (tip.hidden) return openAfterPause();
      if (!el.matches('canvas,#board') || describe(el, p)?.name === heading.textContent) return;
    }
    close();
    bind(el);
    point = p;
    source = how;
    signature = key(el);
    openAfterPause();
  }
  function leaveHover() {
    if (tip.hidden) close();
    else if (!hideTimer) hideTimer = setTimeout(close, 180);
  }
  function hover(e) {
    if (e.pointerType === 'touch' || e.buttons || touches.size) return;
    if (tip.contains(e.target)) {
      clearTimeout(hideTimer);
      hideTimer = null;
      return;
    }
    const el = targetAt(e.target);
    if (el) enter(el, { x: e.clientX, y: e.clientY }, 'hover');
    else if (source === 'hover') leaveHover();
  }
  document.addEventListener(
    'pointermove',
    (e) => {
      if (press?.id === e.pointerId) {
        const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slop;
        if (
          moved ||
          (tip.hidden && targetAt(document.elementFromPoint(e.clientX, e.clientY)) !== anchor)
        )
          dismiss();
      }
      hover(e);
    },
    true
  );
  document.addEventListener(
    'pointerout',
    (e) => {
      if (
        e.pointerType !== 'touch' &&
        source === 'hover' &&
        !tip.contains(e.relatedTarget) &&
        !anchor?.contains(e.relatedTarget)
      ) {
        leaveHover();
      }
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      keyboard = false;
      swallow = null;
      if (e.pointerType === 'touch') touches.add(e.pointerId);
      if (tip.contains(e.target) && touches.size < 2) return;
      if (source === 'click' && anchor === targetAt(e.target)) return;
      dismiss();
      if (e.pointerType !== 'touch' || touches.size !== 1 || !e.isPrimary) return;
      const el = targetAt(e.target);
      if (!el) return;
      const x = e.clientX,
        y = e.clientY;
      press = { id: e.pointerId, x, y, slop: el.matches('canvas,#board,#board *') ? 4 : 8 };
      enter(el, { x, y }, 'touch');
    },
    true
  );
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(
      type,
      (e) => {
        touches.delete(e.pointerId);
        if (press?.id === e.pointerId) {
          press = null;
          if (tip.hidden || type === 'pointercancel') close();
        }
        if (type === 'pointerup' && swallow?.id === e.pointerId) {
          e.preventDefault();
          // Map controls use pointerup itself to select a tile. Release their drag state instead.
          if (swallow.el.matches('canvas,#board,#board *')) {
            e.target.dispatchEvent(
              new PointerEvent('pointercancel', {
                bubbles: true,
                pointerId: e.pointerId,
                pointerType: 'touch'
              })
            );
            e.stopImmediatePropagation();
          }
        }
      },
      true
    );
  document.addEventListener(
    'click',
    (e) => {
      if (swallow && e.detail !== 0) {
        swallow = null;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const el = targetAt(e.target);
      if (el?.hasAttribute('data-click-help')) {
        if (anchor === el && source === 'click') return close();
        close();
        bind(el);
        point = null;
        source = 'click';
        signature = key(el);
        show();
      } else if (!tip.contains(e.target)) close();
    },
    true
  );
  document.addEventListener(
    'contextmenu',
    (e) => {
      if ((press || swallow) && targetAt(e.target)) e.preventDefault();
    },
    true
  );
  document.addEventListener(
    'focusin',
    (e) => {
      if (keyboard || (focusVisible && e.target.matches?.(':focus-visible'))) enter(targetAt(e.target), null, 'focus');
    },
    true
  );
  document.addEventListener(
    'focusout',
    (e) => {
      const old = e.target;
      queueMicrotask(() => {
        if (source === 'focus' && anchor === old && old.isConnected && document.activeElement !== old)
          close();
      });
    },
    true
  );
  document.addEventListener(
    'keydown',
    (e) => {
      keyboard = true;
      swallow = null;
      if (e.target.hasAttribute?.('data-click-help') && ['Enter',' '].includes(e.key)) {
        e.preventDefault();
        e.target.click();
      }
      if (e.key === 'Escape' && anchor) {
        if (!tip.hidden) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        dismiss();
      }
    },
    true
  );
  function refresh() {
    if (!tip.hidden && anchor?.isConnected) show();
  }
  document.addEventListener(
    'change',
    (e) => {
      if (e.target === anchor) refresh();
    },
    true
  );
  function dismiss() {
    press = null;
    close();
  }
  document.addEventListener(
    'scroll',
    (e) => {
      if (tip.contains(e.target)) return;
      if (source === 'focus' && anchor === document.activeElement) {
        if (!tip.hidden) position();
      } else dismiss();
    },
    true
  );
  document.addEventListener(
    'wheel',
    (e) => {
      if (!tip.contains(e.target)) dismiss();
    },
    { capture: true, passive: true }
  );
  window.addEventListener('resize', dismiss);
  window.addEventListener('blur', () => {
    touches.clear();
    dismiss();
  });
  document.addEventListener(
    'close',
    (e) => {
      if (anchor && e.target.contains(anchor)) dismiss();
    },
    true
  );
  // The HUD refreshes during a march. Reattach to the same control if its DOM node was replaced.
  new MutationObserver(() => {
    if (!anchor || anchor.isConnected) return;
    const host = document.querySelector('dialog[open]') || document;
    const replacement =
      source === 'focus' || source === 'click'
        ? [...host.querySelectorAll(selector)].find((el) => key(el) === signature)
        : targetAt(document.elementFromPoint(point.x, point.y));
    if (!replacement || key(replacement) !== signature) return dismiss();
    // Keep the original timer running while the same control is redrawn.
    clearAnchor();
    bind(replacement);
    if (source === 'focus') {
      if (document.activeElement === document.body) replacement.focus({ preventScroll: true });
      if (document.activeElement !== replacement) return dismiss();
    }
    refresh();
  }).observe(document.body, { childList: true, subtree: true });
  refresh.dismiss = dismiss;
  return refresh;
}
