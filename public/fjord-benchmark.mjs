import { col, row } from './league-map.mjs';

const round = (n) => Math.round(n * 100) / 100;
const heap = () => performance.memory?.usedJSHeapSize ?? null;

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const m = (sorted.length - 1) / 2;
  return {
    median: round((sorted[Math.floor(m)] + sorted[Math.ceil(m)]) / 2),
    p95: round(sorted[Math.ceil(sorted.length * .95) - 1]),
    max: round(sorted.at(-1)),
  };
}

function summarize(frames, paint) {
  const durationMs = frames.reduce((sum, dt) => sum + dt, 0);
  return {
    samples: frames.length, durationMs: round(durationMs), fps: round(1000 * frames.length / durationMs),
    frameMs: stats(frames), paintMs: stats(paint),
  };
}

function environment(chart) {
  return {
    browser: navigator.userAgent, platform: navigator.platform, logicalCores: navigator.hardwareConcurrency,
    deviceMemoryGiB: navigator.deviceMemory ?? null, touchPoints: navigator.maxTouchPoints,
    viewport: [innerWidth, innerHeight], screen: [screen.width, screen.height], dpr: devicePixelRatio,
    canvasCss: [chart.el.clientWidth, chart.el.clientHeight], canvasPixels: [chart.el.width, chart.el.height],
    reducedMotion: chart.atmosphere.motion.matches || document.documentElement.dataset.asgardMotion === 'reduced',
    // Viewport emulation can spoof the device and browser. Attach the actual model to the report separately.
    physicalDeviceVerified: false,
  };
}

// CPU time covers Chart.paint() only. The interval to the *next* animation
// frame includes scheduling, input work and compositing. Do not trim stalls.
function pass(probe, { warmup, duration, signal, progress }) {
  const home = probe.s.me.home;
  const x = Math.sqrt(3) * (col(home) + (row(home) & 1) / 2), y = row(home) * 1.5;
  const width = probe.el.clientWidth, height = probe.el.clientHeight, dpr = devicePixelRatio;
  const frames = [], paint = [];
  return new Promise((resolve, reject) => {
    let request, warmStart, start, previous, heapStart, second;
    function cleanup() {
      cancelAnimationFrame(request);
      signal?.removeEventListener('abort', abort);
      document.removeEventListener('visibilitychange', checkVisibility);
      window.removeEventListener('pagehide', hide);
    }
    function fail(error) { cleanup(); reject(error); }
    function abort() { fail(new DOMException('Проверка отменена.', 'AbortError')); }
    function hide() { fail(new Error('Вкладка была скрыта. Запустите проверку заново.')); }
    function checkVisibility() { if (document.hidden) hide(); }
    function frame(now) {
      try {
        if (document.hidden) return hide();
        if (probe.el.clientWidth !== width || probe.el.clientHeight !== height || devicePixelRatio !== dpr)
          throw Error('Размер карты изменился. Запустите проверку заново.');
        if (probe.art.schematic) throw Error('Для сравнения включите рисованную карту.');
        warmStart ??= now;
        if (start === undefined && now - warmStart >= warmup) {
          start = now;
          heapStart = heap();
        }
        const elapsed = start === undefined ? now - warmStart - warmup : now - start;
        if (previous !== undefined) frames.push(now - previous);
        if (elapsed >= duration) {
          cleanup();
          resolve({ frames, paint, heapStart, heapEnd: heap() });
          return;
        }
        // The same timed path visits the bay, town and ridge regardless of frame rate.
        const phase = elapsed * 2 * Math.PI / Math.min(duration, 10000);
        probe.x = x + Math.sin(phase) * 3.8;
        probe.y = y + Math.cos(phase * 2) * 2.4;
        probe.z = 44 - Math.cos(phase) * 24;
        if (second !== Math.floor(elapsed / 1000)) {
          second = Math.floor(elapsed / 1000);
          probe.focus = probe.hit(width / 2, height / 2);
          probe.unit = probe.data.get(probe.focus)?.units?.[0]?.id ?? null;
          progress(second < 0 ? 'прогрев' : Math.ceil((duration - elapsed) / 1000) + ' с');
        }
        const before = performance.now();
        probe.paint();
        if (start !== undefined) {
          paint.push(performance.now() - before);
          previous = now;
        }
        request = requestAnimationFrame(frame);
      } catch (error) { fail(error); }
    }
    if (signal?.aborted) return abort();
    if (document.hidden) return hide();
    signal?.addEventListener('abort', abort);
    document.addEventListener('visibilitychange', checkVisibility);
    window.addEventListener('pagehide', hide);
    request = requestAnimationFrame(frame);
  });
}

async function compare(chart, onProgress, signal, smoke) {
  if (!chart.el.clientWidth || !chart.el.clientHeight) throw Error('Сначала откройте карту.');
  const { fjord } = chart;
  const { enabled, pointer } = fjord;
  const repetitions = smoke ? 1 : 3, warmup = smoke ? 250 : 2000, duration = smoke ? 1000 : 20000;
  const report = {
    version: 1, startedAt: new Date().toISOString(), smoke, environment: environment(chart),
    warmupMs: warmup, requestedDurationMs: duration, repetitions, runs: [], summary: [],
  };
  // Use the live canvas and caches, but keep the test camera, selection,
  // snapshot and orders separate. Never call go(), shifted() or player input.
  const probe = Object.assign(Object.create(chart), {
    draw() {}, exits: [], pointers: new Map(), plan: null, targeting: false, draftLegs: null, routesDrawn: true,
  });
  const scenes = [fjord.sample(false), fjord.sample(true)];
  const groups = new Map();
  let wakeLock;
  try {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* Optional on file:// */ }
    fjord.pointer = null;
    for (let i = 0; i < repetitions; i++) {
      for (const [index, snapshot] of scenes.entries()) {
        probe.s = null; // No transition trails between independent fixtures.
        probe.update(snapshot, true);
        const scene = index ? 'dense' : 'normal';
        for (const relief of i % 2 ? [true, false] : [false, true]) {
          const mode = relief ? '2.5D' : 'classic';
          fjord.enabled = relief;
          probe.atmosphere.update([], probe.z);
          const position = (report.runs.length + 1) + '/' + repetitions * 4;
          const progress = (text) => onProgress?.(position + ' · ' + (relief ? '2.5D' : '2D') + ' · ' + text);
          const { frames, paint, heapStart, heapEnd } = await pass(probe, { warmup, duration, signal, progress });
          const spec = { scene, mode, pitch: probe.pitch };
          report.runs.push({
            ...spec, pass: i + 1, ...summarize(frames, paint), heapStartBytes: heapStart, heapEndBytes: heapEnd,
          });
          const key = scene + mode;
          if (!groups.has(key)) groups.set(key, { spec, frames: [], paint: [] });
          const all = groups.get(key);
          all.frames.push(...frames);
          all.paint.push(...paint);
        }
      }
    }
    for (const { spec, frames, paint } of groups.values()) report.summary.push({ ...spec, ...summarize(frames, paint) });
    return report;
  } finally {
    wakeLock?.release().catch(() => {});
    fjord.enabled = enabled;
    fjord.pointer = pointer;
    fjord.stop();
    probe.hasMarches = false;
    probe.paintRoutes();
    chart.draw();
  }
}

export async function benchmarkFjord(chart, onProgress, signal) {
  return compare(chart, onProgress, signal, false);
}

// Browser QA only. A smoke report must never count as a device benchmark.
export async function smokeFjord(chart, onProgress, signal) {
  return compare(chart, onProgress, signal, true);
}
