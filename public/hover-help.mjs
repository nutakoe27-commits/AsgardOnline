// One tooltip for the page, including controls added by a later game update.
export function installHelp(describe, extra = '') {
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
    keyboard = true,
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
  function enter(el, p, how, delay = 0) {
    if (!el) return close();
    clearTimeout(hideTimer);
    hideTimer = null;
    if (anchor === el && source === how) {
      const moved = point && p && (point.x !== p.x || point.y !== p.y);
      point = p;
      if (moved && el.matches('canvas,#board') && !tip.hidden) show();
      return;
    }
    close();
    anchor = el;
    point = p;
    source = how;
    signature = key(el);
    previousTitle = el.getAttribute('title');
    if (previousTitle != null) el.removeAttribute('title');
    if (delay) timer = setTimeout(show, delay);
    else show();
  }
  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }
  function hover(e) {
    if (e.pointerType === 'touch' || e.buttons) return;
    if (source === 'focus' && e.type === 'pointerover') return;
    if (tip.contains(e.target)) {
      clearTimeout(hideTimer);
      return;
    }
    const el = targetAt(e.target);
    if (el) enter(el, { x: e.clientX, y: e.clientY }, 'hover', 300);
    else if (source === 'hover' && !hideTimer) hideTimer = setTimeout(close, 180);
  }
  document.addEventListener('pointerover', hover, true);
  document.addEventListener(
    'pointermove',
    (e) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) cancelPress();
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
        clearTimeout(hideTimer);
        hideTimer = setTimeout(close, 180);
      }
    },
    true
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      keyboard = false;
      swallow = null;
      if (tip.contains(e.target)) return;
      close();
      cancelPress();
      if (e.pointerType !== 'touch') return;
      touches.add(e.pointerId);
      const el = targetAt(e.target);
      if (!el || touches.size !== 1) return;
      const x = e.clientX,
        y = e.clientY;
      press = {
        x,
        y,
        timer: setTimeout(() => {
          enter(el, { x, y }, 'touch');
          if (!tip.hidden) swallow = { id: e.pointerId, el };
        }, 520)
      };
    },
    true
  );
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(
      type,
      (e) => {
        touches.delete(e.pointerId);
        cancelPress();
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
      if (!tip.contains(e.target)) close();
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
      if (keyboard) enter(targetAt(e.target), null, 'focus');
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
      if (e.key === 'Escape' && !tip.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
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
    cancelPress();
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
  window.addEventListener('resize', dismiss);
  window.addEventListener('blur', dismiss);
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
    const p = point,
      how = source,
      sig = signature;
    const host = document.querySelector('dialog[open]') || document;
    const replacement =
      how === 'focus'
        ? [...host.querySelectorAll(selector)].find((el) => key(el) === sig)
        : p && targetAt(document.elementFromPoint(p.x, p.y));
    close();
    if (replacement && key(replacement) === sig) {
      if (how === 'focus' && document.activeElement === document.body)
        replacement.focus({ preventScroll: true });
      if (how !== 'focus' || document.activeElement === replacement) enter(replacement, p, how);
    }
  }).observe(document.body, { childList: true, subtree: true });
  return refresh;
}
