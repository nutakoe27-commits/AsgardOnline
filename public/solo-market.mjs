import { materials, storageCapacity } from './kingdom-economy.mjs';

// Exchange values use the same relative weights as the North barter catalogue.
// AI quotes are executable against current stock, never a second copy of it.
const weights = { provisions:1, timber:2, stone:3, iron:5 };
const reserve = { provisions:180, timber:90, stone:80, iron:30 };
const special = { farm:'provisions', iron:'iron', raven:'iron', crown:'stone', faith:'stone' };
const cargo = { provisions:52, timber:44, stone:32, iron:16, silver:65 };
const limit = { provisions:190, timber:180, stone:110, iron:65, silver:230 };
const period = 6;

export function prepareBazaar(w) {
  w.bazaar ??= { merchant:{ id:'guest', name:'Купцы фьорда', stock:{...cargo} },
    next:w.tick + period - w.tick%period, used:{}, receipts:[], returns:{} };
  for (const set of [w.trade?.offers,w.trade?.bids]) for (const order of Object.values(set || {}))
    order.until ??= w.tick + 12;
}

// Both the payment preview and settlement can free space for a previously
// withdrawn lot. The preview passes copies of the stock and the reserve.
export function releaseReturns(stock, pending, cap) {
  for (const [k,n] of Object.entries(pending)) {
    const accepted = Math.min(n,Math.max(0,cap[k]-stock[k]));
    stock[k] += accepted;
    pending[k] -= accepted;
    if (!pending[k]) delete pending[k];
  }
}

export function reclaim(w,h,cap) {
  if (w.bazaar?.returns) releaseReturns(h.stock,w.bazaar.returns,cap);
}

function* partners(w,h) {
  yield [w.bazaar.merchant,limit,null];
  const p = w.north.players[h.id];
  if (p.embargo>w.tick) return;
  for (const id of Object.keys(p.contacts).sort()) {
    const c=w.north.clans[id], l=p.contacts[id];
    if (!c || l.war || l.relation < -40 || (c.lord && c.lord!==h.id) || w.north.sites[c.k]?.owner!==id) continue;
    yield [c,storageCapacity([c]),l];
  }
}

function quotes(w,h) {
  const book=[];
  for (const [c,cap,l] of partners(w,h)) {
    const s=c.stock;
    for (const [key,weight] of Object.entries(weights)) {
      const target = l ? reserve[key] + (key==='timber' && (c.project || !c.buildings.includes('granary')) ? 60 : 0) : cargo[key];
      const shortage = Math.max(-1,Math.min(1,1-s[key]/target));
      const favour = l ? Math.max(-.04,Math.min(.04,l.relation/1000)) : 0;
      for (const bid of [true,false]) {
        const token = [c.id,key,bid?'bid':'sell'].join('.');
        const used = w.bazaar.used[token] || 0;
        const quota = (key==='iron'?12:36) - used;
        const unit = weight/4 * (bid ? .76 + shortage*.12 + favour : 1.30 + shortage*.18 - favour);
        const excess = s[key] - (l ? target * (key===special[c.kind] ? .65 : 1) : 0);
        const free = bid ? Math.min(cap[key]-s[key],l ? target-s[key] : quota,(s.silver-(l?40:0))/unit)
          : Math.min(excess,(cap.silver-s.silver)/unit);
        const available = Math.floor(Math.min(quota,free));
        const amount = Math.min(available, key==='iron'?6:16);
        const price = bid ? Math.floor(unit*amount) : Math.ceil(unit*amount);
        if (amount<=0 || price<=0) continue;
        const id = ['ai',token,w.tick,used,amount,price].join('/');
        const item = {id,ai:true,[bid?'buyer':'seller']:c.name, material:key,amount,price,available,until:w.bazaar.next};
        book.push({c,cap,token,bid,unit,item});
      }
    }
  }
  return book;
}

export function aiBook(w,h) {
  const result={ offers:[], bids:[], shipment:w.bazaar.next, receipts:w.bazaar.receipts, returns:{...w.bazaar.returns} };
  for (const q of quotes(w,h)) result[q.bid?'bids':'offers'].push(q.item);
  return result;
}

function receipt(w,h,text,fields={}) {
  const row={tick:w.tick,text,...fields};
  w.bazaar.receipts.unshift(row);
  w.bazaar.receipts.length=Math.min(40,w.bazaar.receipts.length);
  h.events.unshift({id:++w.serial,kind:'trade',tick:w.tick,text,k:h.capital});
  h.events.length=Math.min(100,h.events.length);
}

function settle(w,h,cap,q,activity,order) {
  const {c,bid,token,item}=q;
  const {material:k,amount:n,price:p}=order || item;
  const give=bid?k:'silver', cost=bid?n:p, get=bid?'silver':k, gain=bid?p:n;
  if (h.stock[get]+gain>cap[get]) return 'Освободите место · '+materials[get]+'.';
  if (!order && h.stock[give]<cost) return 'Недостаточно запасов · '+materials[give]+'.';
  if (c.stock[get]<gain || c.stock[give]+cost>q.cap[give]) return 'Изменились запасы партнёра.';
  if (!order) h.stock[give]-=cost;
  h.stock[get]+=gain;
  c.stock[get]-=gain;
  c.stock[give]+=cost;
  w.bazaar.used[token]=(w.bazaar.used[token]||0)+n;
  activity(w,h,bid?'earned':'spent',p);
  if(h.research){
    const p=h.research.pending;p.deal=1;if(!bid)p.buy=1;
    if(get==='iron')p.iron=(p.iron||0)+gain;
  }
  activity(w,h,'deals',1);
  const trade=w.trade ??= {offers:{},contracts:{},prices:{}};
  trade.prices[k]=Math.round(100*p/n)/100;
  const history=(trade.history??={})[k]??=[];
  history.push({tick:w.tick,amount:n,price:p});
  if (history.length>96) history.shift();
  receipt(w,h,c.name+' · ИИ · '+(bid?'Продано':'Куплено')+' · '+materials[k]+' × '+n+' за '+p+' серебра.',
    {material:k,amount:n,price:p,partner:c.id,sale:bid});
  reclaim(w,h,cap);
}

function refund(w,h,cap,set,o,expired=false) {
  const key=o.seller?o.material:'silver';
  const pending=w.bazaar.returns;
  pending[key]=(pending[key]||0)+(o.seller?o.amount:o.price);
  delete set[o.id];
  reclaim(w,h,cap);
  receipt(w,h,(expired?'Срок истёк':'Заявка снята')+' · '+materials[o.material]+' × '+o.amount+
    (pending[key]?' · остаток вернётся при освобождении места.':' · резерв возвращён.'));
}

export function bazaarOrder(w,h,cmd,cap,activity,open) {
  const {action,id}=cmd;
  if (action==='withdraw-offer'||action==='withdraw-bid') {
    const set=action==='withdraw-bid'?w.trade.bids:w.trade.offers;
    const o=typeof id==='string' && set && Object.hasOwn(set,id) && set[id];
    if (!o || (o.seller??o.buyer)!==h.id) throw Error('Заявка уже закрыта.');
    refund(w,h,cap,set,o);
    return true;
  }
  if (!open) throw Error('Изучите «Купеческое дело» и постройте рынок.');
  if (action==='sell'||action==='bid') {
    if (Object.keys(w.bazaar.returns).length) throw Error('Освободите место для возврата резерва.');
    return false;
  }
  if (action==='buy-fair') return false;
  const q=quotes(w,h).find(q=>q.item.id===id && action===(q.bid?'fill-bid':'buy'));
  if (!q) throw Error('Лот недоступен. Проверьте актуальные условия партнёров.');
  const reason=settle(w,h,cap,q,activity);
  if (reason) throw Error(reason);
  return true;
}

export function clearBazaar(w,h,cap,activity,open) {
  const b=w.bazaar;
  if (w.tick>=b.next) {
    const s=b.merchant.stock;
    for (const [k,n] of Object.entries(cargo))
      s[k]=Math.min(limit[k],Math.floor(.55*s[k])+n);
    b.used={};
    b.next=w.tick+period;
  }
  reclaim(w,h,cap);
  for (const [bid,set] of [[true,w.trade?.offers],[false,w.trade?.bids]]) {
    const rows=Object.values(set||{}).sort((a,b)=>(bid?1:-1)*(a.price/a.amount-b.price/b.amount) ||
      Number(a.id.split('-').at(-1))-Number(b.id.split('-').at(-1)));
    for (const o of rows) {
      if (w.tick>=o.until) { refund(w,h,cap,set,o,true); continue; }
      if (!open) { o.wait='Рынок закрыт.'; continue; }
      const matches=quotes(w,h).filter(q=>q.bid===bid && q.item.material===o.material && q.item.available>=o.amount)
        .sort((a,b)=>(bid?-1:1)*(a.unit-b.unit));
      const q=matches.find(q=>bid ? q.unit*o.amount>=o.price : q.unit*o.amount<=o.price);
      if (!q) {
        o.wait=!matches.length?'Нет партнёра на весь объём. Разделите лот.':bid?'Цена выше спроса.':'Цена ниже предложений.';
        continue;
      }
      o.wait=settle(w,h,cap,q,activity,o);
      if (!o.wait) delete set[o.id];
    }
  }
}
