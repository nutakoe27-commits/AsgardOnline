const prefix = '/api/kingdom/';
const timeout = 8_000;
const refreshDelay = 5_000;
const defaultRadius = 12;
const randomRequest = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
  (byte) => byte.toString(16).padStart(2, '0')).join('');

export class KingdomClient {
  constructor({ fetch = globalThis.fetch.bind(globalThis), clock = Date.now, requestId = randomRequest, world, visit } = {}) {
    this.fetch = fetch;
    this.clock = clock;
    this.requestId = requestId;
    this.world = world;
    this.visit = visit;
    this.viewport = { center: undefined, radius: defaultRadius };
    this.generation = 0;
    this.offset = 0;
    this.needsState = false;
  }

  async request(kind, { query = {}, body } = {}) {
    const visit = globalThis.document?.hidden ? undefined : this.visit;
    const generation = this.generation;
    const params = new URLSearchParams(Object.entries({ world: this.world, visit, ...query })
      .filter(([, value]) => value !== undefined));
    const response = await this.fetch(prefix + kind + (params.size ? '?' + params : ''), {
      signal: AbortSignal.timeout(timeout), credentials: 'same-origin', cache: 'no-store',
      ...(body === undefined ? {} : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }),
    });
    const time = response.headers.get('X-Asgard-Time');
    const result = response.status === 304 ? null : await response.json();
    if (result?.world && this.world && result.world !== this.world)
      throw Object.assign(Error('Мир изменился. Вернитесь к списку миров.'), { status: 409 });
    if (generation === this.generation && time && Number.isSafeInteger(Number(time)))
      this.offset = Number(time) - this.clock();
    if (response.ok || response.status === 304) return result;
    const error = Error(result.error || 'Мир временно недоступен.');
    error.status = response.status;
    throw error;
  }

  serverNow() { return this.clock() + this.offset; }

  apply(snapshot, generation) {
    if (!snapshot || generation !== this.generation) return false;
    const prior = this.snapshot;
    if (prior && (snapshot.season < prior.season ||
      snapshot.season === prior.season && snapshot.revision < prior.revision)) return false;
    const focus = snapshot.north?.focus ?? undefined;
    if (focus && focus !== this.viewport.north) return false;
    // A detail request can return at exactly the same world revision and camera position.
    const redraw = prior?.season !== snapshot.season || prior?.revision !== snapshot.revision ||
      (prior?.north?.focus ?? undefined) !== focus ||
      prior?.region?.center !== snapshot.region?.center || prior?.region?.radius !== snapshot.region?.radius;
    this.snapshot = snapshot;
    if (redraw) this.onSnapshot?.(snapshot);
    return true;
  }

  async enter() {
    const generation = this.generation;
    const snapshot = await this.request('session', { query: this.viewport, body: {} });
    if (!this.apply(snapshot, generation)) throw Error('Мир изменился. Обновите страницу.');
    this.viewport.center ??= snapshot.region?.center ?? snapshot.house.capital;
    return snapshot;
  }

  start({ onSnapshot, onError } = {}) {
    this.onSnapshot = onSnapshot;
    this.onError = onError;
    this.running = true;
    this.schedule(this.needsState ? 120 : refreshDelay);
  }

  stop() {
    this.running = false;
    this.generation++;
    clearTimeout(this.timer);
    this.onSnapshot = this.onError = undefined;
  }

  schedule(delay) {
    if (!this.running || this.pending) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), delay);
  }

  setViewport(center, radius = defaultRadius) {
    if (this.viewport.center === center && this.viewport.radius === radius) return;
    this.updateViewport({ center, radius });
  }

  setNorth(id) {
    if (this.viewport.north === id) return;
    this.updateViewport({ north: id });
  }

  updateViewport(changes) {
    this.viewport = { ...this.viewport, ...changes };
    this.generation++;
    this.needsState = true;
    this.schedule(120);
  }

  async refresh() {
    if (this.pending) return;
    this.pending = true;
    this.needsState = false;
    const generation = this.generation;
    const query = { ...this.viewport };
    const region = this.snapshot?.region;
    if (region && region.center === query.center && region.radius === query.radius &&
        (this.snapshot.north?.focus ?? undefined) === query.north)
      query.revision = this.snapshot.revision;
    try {
      this.apply(await this.request('state', { query }), generation);
    } catch (error) {
      if (generation !== this.generation) return;
      if (error.status === 404 && this.snapshot?.nextSeason && this.serverNow() >= this.snapshot.nextSeason) {
        try { await this.enter(); }
        catch (failure) { this.onError?.(failure); }
      } else this.onError?.(error);
    } finally {
      this.pending = false;
      this.schedule(this.needsState ? 120 : refreshDelay + Math.random() * 650);
    }
  }

  async order(command) {
    const generation = this.generation;
    const world = this.world;
    const options = { query: this.viewport, body: { request: this.requestId(), season: this.snapshot?.season, command } };
    let snapshot;
    try { snapshot = await this.request('order', options); }
    catch (error) {
      if (world !== this.world || this.running === false || error.status && error.status < 500) throw error;
      snapshot = await this.request('order', options);
    }
    this.apply(snapshot, generation);
    if (generation !== this.generation && (!this.snapshot || snapshot.revision > this.snapshot.revision)) {
      this.needsState = true;
      this.schedule(120);
    }
    return snapshot;
  }

  preview(unit, target) { return this.request('preview', { query: { unit, target } }); }

  inspect(tile) { return this.request('inspect', { query: { tile } }); }
}
