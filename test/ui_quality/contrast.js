// Run in the game page. Images and gradients are reported for separate visual inspection.
(sampleSelector) => {
  const rgba = value => {
    const numbers = (value.match(/[\d.]+/g) || []).map(Number);
    if (numbers.length === 3) numbers.push(1);
    return numbers;
  };
  function over(top, bottom) {
    const remainder = bottom[3] * (1 - top[3]);
    const alpha = top[3] + remainder;
    if (!alpha) return [0, 0, 0, 0];
    return [...top.slice(0, 3).map((n, i) => (n * top[3] + bottom[i] * remainder) / alpha), alpha];
  }
  function luminance(rgb) {
    const [r, g, b] = rgb.map(n => (n /= 255) <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }

  const findings = [], samples = [], textured = new Set();
  const layers = new WeakMap();
  function layer(el) {
    if (!layers.has(el)) {
      const style = getComputedStyle(el);
      layers.set(el, {color: rgba(style.backgroundColor), opacity: Number(style.opacity), image: style.backgroundImage !== 'none'});
    }
    return layers.get(el);
  }

  function measure(el, value, minimum, label, pseudo = '') {
    let fg = rgba(value), bg = [0, 0, 0, 0], texture = false;
    if (fg.length !== 4) return;
    if (pseudo) fg[3] *= Number(getComputedStyle(el, pseudo).opacity);
    for (let at = el; at; at = at.parentElement) {
      const surface = layer(at);
      if (surface.image && bg[3] < 1) texture = true;
      fg = over(fg, surface.color);
      bg = over(bg, surface.color);
      fg[3] *= surface.opacity;
      bg[3] *= surface.opacity;
    }
    const paper = [255, 255, 255, 1];
    const a = luminance(over(fg, paper)), b = luminance(over(bg, paper));
    const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const selector = (el.closest('[id]')?.id || '') + ' ' + el.tagName.toLowerCase() + '.' + [...el.classList].slice(0, 2).join('.') + pseudo;
    if (texture) textured.add(selector);
    const result = {ratio: +ratio.toFixed(2), minimum, selector, label, texture};
    if (ratio < minimum) findings.push(result);
    if (sampleSelector && el.matches(sampleSelector)) samples.push(result);
  }

  const root = document.querySelector('dialog[open]') || document.body;
  const elements = [...root.querySelectorAll('*')];
  const tip = document.querySelector('#game-tooltip:not([hidden])');
  if (tip && !root.contains(tip)) elements.push(...tip.children);
  for (const el of elements) {
    if (el.closest('[hidden],[inert],option,script,style,.sr-only,.visually-hidden,.yield-label')) continue;
    // Scrolled content, disabled controls and pointer-transparent labels also need legible ink.
    if (!el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})) continue;
    const icon = el.matches('svg.yield-icon path');
    const field = el.matches('select,input:not([type]),input:is([type=text],[type=search],[type=password],[type=number])');
    const text = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()).filter(Boolean).join(' ');
    if (text || icon || field) {
      const placeholder = el instanceof HTMLInputElement && !el.value && el.placeholder;
      const style = getComputedStyle(el, placeholder ? '::placeholder' : null);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.667 && parseFloat(style.fontWeight) >= 700);
      const label = field ? el.selectedOptions?.[0]?.textContent || el.value || el.placeholder || el.getAttribute('aria-label') || el.id
        : icon ? 'иконка ' + el.closest('svg').dataset.yield : text;
      measure(el, icon ? style.fill : style.color, icon || large ? 3 : 4.5, label.slice(0, 54), placeholder ? '::placeholder' : '');
    }
    if (el.matches('.action-back,.action-home,details > summary,.orders-list li,.story-goals li')) {
      const pseudo = el.matches('summary') ? '::after' : '::before';
      const mark = getComputedStyle(el, pseudo);
      if (mark.content === 'none' || mark.content === 'normal' || mark.display === 'none') continue;
      const ink = el.matches('summary') ? mark.borderBottomColor : el.matches('.action-back,.action-home') ? mark.backgroundColor : mark.color;
      measure(el, ink, el.matches('.orders-list li') ? 4.5 : 3, el.textContent.trim().slice(0, 54), pseudo);
    }
  }
  return {findings, textured: [...textured], ...(sampleSelector ? {samples} : {})};
}
