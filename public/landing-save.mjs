// The course is a local simulation. Only this checkpoint crosses devices;
// it is never submitted to a shared-world command endpoint.
const endpoint = '/api/lobby-account/landing';
const prefix = 'asgard.midgard.landing.1.';
const empty = () => ({ status: 'not_started', step: 1, done: [], world: null });
let current;

function stored(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function persist(session) {
  try { localStorage.setItem(prefix + session.owner, JSON.stringify(session.data)); } catch {}
}

function guest() {
  const local = stored(prefix + 'guest');
  if (local?.status && Array.isArray(local.done)) return local;
  // Do not repurpose the old training world, which has its own saved economy.
  const legacy = Boolean(stored('asgard.kingdom.training.1')?.houses?.raven || stored('asgard.course.v1')?.done?.length);
  return { ...empty(), legacy, status: legacy ? 'skipped' : 'not_started' };
}

function snapshot({ status, step, done, world, legacy }) {
  return { status, step, done: [...done], world: world ?? null, legacy: !!legacy };
}

async function remote() {
  const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw Error('Не удалось загрузить обучение.');
  return response.json();
}

export async function loadLanding(catalogue) {
  // Normal lobby refreshes carry the small summary. The full world is read
  // only on entry into the course, not when the lobby's clock ticks.
  const server = catalogue ? catalogue.landing :
    location.protocol !== 'file:' ? await remote() : null;
  if (!server?.owner) {
    current = { owner: 'guest', data: guest() };
  } else {
    const { owner, revision, request } = server;
    const local = stored(prefix + owner);
    if (catalogue && current?.owner === owner && current.flight) return snapshot(current.data);
    // A previous page may have closed between POST and acknowledgement.
    // Retry only from the same revision, never over newer work elsewhere.
    const pending = local?.pending && local.pending !== request &&
      (local.revision === revision || (local.inFlight && local.inFlight === request));
    const data = pending ? { ...server, ...local, revision } : { ...server };
    current = { owner, data };
    if (pending) flush(current);
    else if (local?.pending || !catalogue) persist(current);
  }
  return snapshot(current.data);
}

function flush(session) {
  if (session.owner === 'guest' || session.locked) return Promise.resolve(snapshot(session.data));
  if (session.flight) return session.flight;
  session.flight = (async () => {
    while (session.data.pending) {
      const row = session.data;
      row.inFlight = row.pending;
      persist(session);
      const body = JSON.stringify({ owner: session.owner, revision: row.revision, request: row.pending,
        status: row.status, step: row.step, done: row.done, world: row.world });
      try {
        const response = await fetch(endpoint, { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 20000,
          signal: AbortSignal.timeout(6000) });
        if (!response.ok) {
          if (response.status < 500) {
            session.locked = true;
            window.dispatchEvent(new CustomEvent('asgard:landing-conflict'));
          }
          break;
        }
        const { revision } = await response.json();
        session.data.revision = revision;
        session.data.request = row.pending;
        delete session.data.inFlight;
        if (row.pending === session.data.pending) delete session.data.pending;
        persist(session);
      } catch {
        // The local checkpoint survives offline play and a tab closing.
        break;
      }
    }
    return snapshot(session.data);
  })().finally(() => { session.flight = null; });
  return session.flight;
}

export function saveLanding(patch) {
  if (!current) throw Error('Сначала загрузите первую высадку.');
  if (current.locked) return Promise.resolve(snapshot(current.data));
  const data = { ...current.data, ...patch };
  // The engine keeps mutating its world after this call. Freeze this save
  // before returning to the caller, including while a previous POST is busy.
  if (patch.world) data.world = structuredClone(patch.world);
  if (patch.done) data.done = [...patch.done];
  if (current.owner !== 'guest') data.pending = crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) => n.toString(16).padStart(2, '0')).join('');
  current.data = data;
  persist(current);
  return flush(current);
}

export function resetLanding() {
  return saveLanding(empty());
}

// Called only after the user registers, never on a login from a shared PC.
export async function importGuestLanding(registration) {
  const account = registration?.landing;
  const local = stored(prefix + 'guest');
  if (!account?.owner || account.revision !== 0 || !local?.status || local.status === 'not_started') return;
  await loadLanding({ landing: account });
  const session = current;
  await saveLanding({ status: local.status, step: local.step, done: local.done, world: local.world });
  // A failed network write may also coincide with a full storage quota.
  // Never delete the only copy or newer guest progress from a second tab.
  if (!session.locked && (!session.data.pending || stored(prefix + account.owner)?.pending === session.data.pending)) {
    try {
      if (localStorage.getItem(prefix + 'guest') === JSON.stringify(local)) localStorage.removeItem(prefix + 'guest');
    } catch {}
  }
}

if (typeof window !== 'undefined') window.addEventListener('online', () => {
  if (current?.data.pending) flush(current);
});
