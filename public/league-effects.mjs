import { isPlotClause } from './plot-yields.mjs';
// Common city yield rules in the Gods & Kings ruleset. Only matched conditions contribute.
const baked = new Map();
function amounts(src) {
  const result = {};
  for (const m of src.matchAll(/([+-]?\d+) (Food|Science|Culture|Gold|Production|Faith|Happiness)/g))
    result[m[2].toLowerCase()] = Number(m[1]);
  return result;
}
function matches(plot, n) {
  return n === 'Water'
    ? ['Ocean', 'Coast'].includes(plot.g)
    : n === 'Land'
      ? !['Ocean', 'Coast'].includes(plot.g)
      : [plot.g, plot.n, plot.work].includes(n);
}
export function ruleYields(rule, ctx, y, pct) {
  if (ctx.plotRules && isPlotClause(rule)) return;
  if (!baked.has(rule)) {
    const base = rule.split(' <')[0],
      req = [...rule.matchAll(/<after discovering \[([^\]]+)\]>/g)].map((m) => m[1]);
    const when = rule.match(
      /<in cities with at least \[(\d+)\] \[(Population|Specialists|Followers of this Religion)\]>/
    );
    const unsupported = rule
      .replace(
        /<after discovering \[[^\]]+\]>|<in cities with at least \[\d+\] \[(?:Population|Specialists|Followers of this Religion)\]>|<while the empire is happy>/g,
        ''
      )
      .includes('<');
    const value = amounts(base.match(/^\[([^\]]+)\]/)?.[1] || '');
    const tile = base.match(/ from \[([^\]]+)\] tiles/),
      each = base.match(/ from every \[([^\]]+)\]/),
      pop = base.match(/ per \[(\d+)\] population/),
      stat = base.match(/^\[([+-]\d+)\]% \[(Food|Science|Culture|Gold|Production|Faith|Happiness)\]/),
      spec = base.includes('from every specialist');
    const direct =
      /^\[[^\]]+\] \[in (all cities|this city|capital|all coastal cities|cities following this religion|all cities with a world wonder|all cities with a garrison)\]$/.test(
        base
      );
    const produce = base.match(
      /^\[([+-]\d+)\]% Production when constructing \[([^\]]+)\] (units|buildings|wonders)/
    );
    baked.set(
      rule,
      !unsupported && (tile || each || pop || stat || spec || direct || produce)
        ? { base, req, when, value, tile, each, pop, stat, spec, produce }
        : null
    );
  }
  const f = baked.get(rule);
  if (!f || f.req.some((t) => !ctx.h.tech.includes(t))) return;
  const { base } = f;
  if (
    (base.includes('[in capital]') && !ctx.capital) ||
    (base.includes('[in all coastal cities]') && !ctx.coastal) ||
    (base.includes('[in all cities with a garrison]') && !ctx.garrison) ||
    (base.includes('[in all cities with a world wonder]') && !ctx.wonders) ||
    (rule.includes('<while the empire is happy>') && ctx.h.happy < 0)
  )
    return;
  if (f.when && (f.when[2] === 'Specialists' ? ctx.specialists : ctx.c.pop) < Number(f.when[1])) return;
  let count = 1;
  if (f.tile)
    count = ctx.plots.filter(
      (p) => matches(p, f.tile[1]) && (!base.includes('without [Forest]') || p.g !== 'Forest')
    ).length;
  else if (f.each) {
    const n = f.each[1];
    count =
      n === 'Wonder'
        ? ctx.wonders
        : ctx.c.buildings.includes(n)
          ? 1
          : ctx.plots.filter((p) => matches(p, n)).length;
  } else if (f.pop) count = Math.floor(ctx.c.pop / Number(f.pop[1]));
  else if (f.spec) count = ctx.specialists;
  if (f.produce) {
    const [, percent, filter, category] = f.produce,
      p = ctx.project;
    if (
      p &&
      p.category === category &&
      ['All', p.name, p.type, p.era, p.military ? 'Military' : 'Civilian'].includes(filter)
    )
      pct.production = (pct.production || 0) + Number(percent);
    return;
  }
  if (f.stat) {
    const key = f.stat[2].toLowerCase();
    pct[key] = (pct[key] || 0) + count * Number(f.stat[1]);
  } else for (const [key, num] of Object.entries(f.value)) y[key] = (y[key] || 0) + num * count;
}
