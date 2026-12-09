// A tutor owns input only while its current lesson is on screen. Capture precedes the
// canvas pointer handlers, delegated commands, keyboard shortcuts and dialog dismissal.
export function tutorialPointer(active, exception, onWarning) {
  const arrow = document.createElement('span');
  arrow.className = 'tutor-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  const ring = document.createElement('span');
  ring.className = 'tutor-ring';
  ring.setAttribute('aria-hidden', 'true');
  const warning = document.createElement('div');
  warning.className = 'tutor-warning';
  warning.setAttribute('role', 'alert');
  warning.hidden = true;
  let pointerStart, target, description = '', frame, timeout;
  function place() {
    frame = 0;
    arrow.hidden = ring.hidden = !active() || !target?.isConnected || !target.getClientRects().length;
    if (arrow.hidden) { if (!active()) warning.hidden = true; return; }
    const r = target.getBoundingClientRect();
    if (target.classList.contains('tutor-land')) {
      const map = target.parentElement.getBoundingClientRect();
      if (r.right <= map.left || r.left >= map.right || r.bottom <= map.top || r.top >= map.bottom) {
        arrow.hidden = ring.hidden = true;
        return;
      }
    }
    Object.assign(ring.style, {left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    const above = r.top >= 38;
    arrow.dataset.side = above ? 'above' : 'below';
    arrow.style.left = Math.max(16, Math.min(innerWidth - 16, r.left + r.width / 2)) + 'px';
    arrow.style.top = (above ? r.top - 3 : r.bottom + 3) + 'px';
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(place);
  }
  function warn(placeName = '') {
    onWarning?.();
    warning.textContent = (placeName ? placeName + '. ' : '') +
      (description ? 'Сейчас другой шаг. ' + description : 'Подожди, наставник выбирает цель.');
    warning.hidden = false;
    clearTimeout(timeout);
    timeout = setTimeout(() => { warning.hidden = true; }, 3600);
  }
  function tabToControl(event) {
    const scope = document.querySelector('dialog[open]') || document;
    const controls = [...scope.querySelectorAll('button, a[href], input, select, summary, [tabindex="0"]')].filter(el =>
      !el.disabled && el.getClientRects().length && (target?.contains(el) || exception(el)));
    if (!controls.length) return;
    event.preventDefault();
    const current = controls.indexOf(document.activeElement);
    const next = current < 0 ? (controls.find(el => target?.contains(el)) || controls[0]) :
      controls[(current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length];
    next.focus();
  }
  function block(event) {
    if (!active()) return;
    if (event.type === 'keydown') {
      if (event.key === 'Tab') { tabToControl(event); return; }
      if (event.metaKey || event.ctrlKey || event.altKey ||
          ['Shift','Control','Alt','Meta','PageDown','PageUp'].includes(event.key)) return;
    }
    const node = event.target;
    const allowed = event.type !== 'cancel' && event.key !== 'Escape' &&
      (target?.contains(node) || exception(node));
    if (allowed) return;
    // Long panels keep their native scrolling.
    if (event.type === 'wheel' && !node.closest?.('canvas')) return;
    if (event.type === 'keydown' && !node.matches?.('input,select,textarea') && !['Enter',' ','Escape','+','=','-','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'pointerdown') {
      pointerStart = [event.clientX,event.clientY];
      if (event.pointerType !== 'touch') warn();
    } else if (event.type === 'pointerup' && pointerStart) {
      if (Math.hypot(event.clientX-pointerStart[0],event.clientY-pointerStart[1]) < 9) warn();
      pointerStart = null;
    } else if (['click','keydown','cancel','contextmenu','wheel','change','beforeinput'].includes(event.type)) warn();
  }
  for (const type of ['pointerdown','pointerup','click','auxclick','dblclick','contextmenu','keydown','cancel','wheel','submit','change','beforeinput','input'])
    window.addEventListener(type, block, { capture:true, passive:false });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, true);
  return {
    warn,
    reposition: schedule,
    point(next, instruction) {
      const host = next?.closest('dialog[open]') || document.querySelector('dialog[open]') || document.body;
      if (arrow.parentNode !== host) host.append(ring, arrow, warning);
      const needsScroll = !target || description !== instruction;
      const changed = next !== target;
      if (changed) {
        target?.classList.remove('tutor-target');
        next?.classList.add('tutor-target');
        target = next;
        if (target) {
          ring.classList.toggle('hex',target.matches('.tutor-land, .city-hex'));
          ring.style.borderRadius = getComputedStyle(target).borderRadius;
        }
      }
      if (description !== instruction) warning.hidden = true;
      description = instruction;
      if (needsScroll && next) requestAnimationFrame(() => {
        if (next !== target || !active()) return;
        if (!next.classList.contains('tutor-land')) next.scrollIntoView({ block:'nearest', inline:'nearest', behavior:'instant' });
        schedule();
      });
      schedule();
    }
  };
}
