// Run inside the visible game page. Textures and gradients are listed for visual review.
() => {
  const rgba = color => (color.match(/[\d.]+/g) || []).map(Number);
  const mix = (top, bottom) => top.slice(0, 3).map((v, i) => v * (top[3] ?? 1) + bottom[i] * (1 - (top[3] ?? 1)));
  function luminance(rgb) {
    const [r, g, b] = rgb.map(n => (n /= 255) <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  const findings = [], textured = new Set();
  const root = document.querySelector("dialog[open]") || document.body;
  for (const el of root.querySelectorAll("*")) {
    if (el.closest("[hidden], [disabled], [inert], option, script, style")) continue;
    const icon = el.matches("svg.yield-icon path");
    const text = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
    if (!text.length && !icon) continue;
    const range = document.createRange();
    if (text.length) range.selectNodeContents(text[0]);
    const rect = icon ? el.getBoundingClientRect() : range.getBoundingClientRect();
    const x = Math.min(innerWidth - 1, (rect.left + rect.right) / 2);
    const y = Math.min(innerHeight - 1, (rect.top + rect.bottom) / 2);
    if (!rect.width || !rect.height || rect.right <= 0 || rect.bottom <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(el.contains(hit) || hit.contains(el) || (icon && el.closest("svg")?.parentElement?.contains(hit)))) continue;
    const style = getComputedStyle(el);
    const layers = [];
    let texture = false;
    for (let at = el; at; at = at.parentElement) {
      const cs = getComputedStyle(at);
      const color = rgba(cs.backgroundColor);
      if (cs.backgroundImage !== "none") texture = true;
      if (color.length >= 3) layers.unshift(color);
      if (color.length === 3 || color[3] === 1) break;
    }
    const label = icon ? "иконка " + (el.closest("button,span,div")?.textContent.trim().slice(0,27) || "") : text.map(n => n.textContent.trim()).join(" ").slice(0,54);
    const selector = (el.closest("[id]")?.id || "") + " " + el.tagName.toLowerCase() + "." + [...el.classList].slice(0,2).join(".");
    if (texture) textured.add(selector);
    const bg = layers.reduce((base, layer) => mix(layer, base), [255,255,255]);
    const fg = rgba(icon ? style.fill : style.color);
    if (fg.length < 3) continue;
    let opacity = 1;
    for (let at=el; at; at=at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
    fg[3] = (fg[3] ?? 1) * opacity;
    const a = luminance(mix(fg, bg)), b = luminance(bg);
    const ratio = (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
    const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.667 && parseFloat(style.fontWeight) >= 700);
    const minimum = icon || large ? 3 : 4.5;
    if (ratio < minimum) findings.push({ratio:+ratio.toFixed(2), minimum, selector, label, texture});
  }
  return {findings, textured:[...textured]};
}
