// The archive uses signed odd-row coordinates up to ±100,000. Keep the large
// coordinates on Board and translate only the render window, by even rows so
// the six neighbours stay the same. No converted key is ever sent in an order.
import { col, row, tile, SIZE } from './league-map.mjs';
import { SQ } from './midgard-projection.mjs';
import { biome, idOf, ITEMS, resourceAt, valid } from './rules.mjs';

const ground = { plain: 'Grassland', woods: 'Forest', hill: 'Hill', peak: 'Mountain', water: 'Coast' };
const resources = { grain: 'Wheat', iron: 'Iron' };
const projects = {
  field: 'farm', mill: 'logging', mine: 'mine', forge: 'smithy', farm: 'farm', market: 'market',
  shrine: 'shrine', academy: 'longhouse', theater: 'hirdHall', harbor: 'harbor'
};
const models = { scout: 'scout', guard: 'axemen', bow: 'archers', heavy: 'shields', longship: 'drakkar' };

export class ChronicleDisplay {
  constructor(board) {
    this.board = board;
    this.el = board.canvas;
    this.kingdomAtlas = true;
    this.pointers = board.pointers;
    this.banners = [];
    this.left = this.north = -SIZE / 2;
  }
  get x() { return this.board.camera.x - this.left * SQ; }
  get y() { return this.board.camera.y - this.north * 1.5; }
  get z() { return this.board.r; }
  set x(value) { this.board.camera.x = value + this.left * SQ; }
  set y(value) { this.board.camera.y = value + this.north * 1.5; }
  set z(value) { this.board.r = value; }
  draw() { this.board.draw(); }
  clamp() { this.board.clamp(); }
  shifted() {} // Each archive snapshot already contains the entire known area.
  key(p) { return p ? tile(p.x - this.left, p.y - this.north) : -1; }
  coordinates(k) {
    if (k < 0) return null;
    const p = { x: col(k) + this.left, y: row(k) + this.north };
    return valid(p) ? p : null;
  }
  hit(x, y) { return this.key(this.board.flatCell({ x, y })); }
  screenPoint(k) {
    if (this.relief) return this.relief.point(k);
    const p = this.coordinates(k);
    if (!p) return null;
    const pos = this.board.pixel(p);
    return [pos.x, pos.y];
  }
  pickAt(x, y) {
    if (!this.relief) return { k: this.hit(x, y) };
    const label = !this.targeting && this.banners.find(b =>
      Math.abs(b.x - x) <= b.w / 2 && Math.abs(b.y - y) <= b.h / 2);
    return label || this.relief.pick(x, y);
  }
  update(view) {
    const { world, selected, sites, cursor, targeting } = view;
    const half = SIZE / 2;
    if (Math.max(Math.abs(this.x / SQ - half), Math.abs(this.y / 1.5 - half)) > half * .75) {
      this.left = Math.round(this.board.camera.x / SQ / half) * half - half;
      this.north = Math.round(this.board.camera.y / 1.5 / half) * half - half;
      this.snapshot = null;
    }
    if (this.snapshot !== world) {
      this.data = this.convert(view);
      this.snapshot = world;
    }
    this.targeting = !!targeting;
    this.focus = this.key(selected);
    this.unit = selected?.unit;
    this.plan = cursor ? { path: [this.key(cursor)] } : null;
    this.exits = Array.from(sites.keys(), id => {
      const [x, y] = id.split(',').map(Number);
      return this.key({ x, y });
    });
  }
  convert({ world, seen, visible }) {
    const tiles = new Map();
    const owner = o => o === world.me ? 1 : world.council?.e?.relations?.[o] === 'war' ? 0 : 2;
    const live = p => visible.has(idOf(p)) ? tiles.get(this.key(p)) : null;
    for (const id of seen) {
      const [x, y] = id.split(',').map(Number), p = { x, y }, k = this.key(p);
      if (k < 0 || !valid(p)) continue;
      tiles.set(k, { k, v: true, g: ground[biome(p, world.seed)],
        n: resources[resourceAt(p, world.seed)], rememberedOnly: !visible.has(id), units: [] });
    }
    for (const c of [...world.villages, ...world.cities]) {
      const t = tiles.get(this.key(c));
      if (!t) continue;
      const faction = owner(c.owner);
      t.c = { name: c.name, kind: c.districts ? 'city' : 'village', owner: faction, buildings: [] };
      t.overlay = c.owner === world.me ? '#edb655' : c.owner === 'free' ? '#eee2bd' : '#d35d47';
      if (t.rememberedOnly) continue;
      if (c.structures?.includes('walls')) t.c.buildings.push('palisade');
      for (const plot of [...(c.plots ?? []), ...(c.districts ?? [])]) {
        const dst = live(plot), kind = projects[plot.type];
        if (dst && kind) dst.work = { kind, owner: faction };
      }
      for (const job of c.queue ?? []) {
        const dst = job.at && live(job.at);
        if (dst) dst.construction = true;
      }
    }
    for (const site of world.sites) {
      const t = live(site);
      if (t && !site.excavated) t.marker = ['sites', 'Ruins'];
    }
    for (const u of world.units) {
      const t = live(u);
      if (!t) continue;
      // Specialists retain their own name on the banner and letter in the
      // compact overlay even when using a generic figurine.
      t.units.push({ id: u.id, owner: owner(u.owner), kind: models[u.type] ?? 'levy',
        label: ITEMS[u.type].name });
    }
    return tiles;
  }
}
