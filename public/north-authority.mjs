import { finalTick } from './kingdom-season.mjs';
// Relations are directed. A trade contract, a right of passage and a political
// treaty can coexist. Only human -> independent AI edges are legal here.
import { allowed, deed, due, live, pay, shift, tell } from './north-core.mjs';
import { capacityOf } from './kingdom-engine.mjs';
import { ownedCompanies } from './kingdom-index.mjs';
import { distance } from './league-map.mjs';

export const authorityRules={ passHours:48, dailyDuty:24, tributeDays:7, defenceHours:24,
  pledgeFood:20, administrationCost:5, releaseBonus:12, allianceCost:5 };
const forms={ vassal:'Вассалитет',annex:'Присоединение',protector:'Протекторат' };
const parties = {peace:'Мир',alliance:'Союз',trade:'Торговля',pass:'Проход',truce:'Перемирие'};
function protectedElsewhere(w,h,c) {
  return c.lord || w.houses[c.id] || w.north.clans[h.id] || c.counterpart && c.counterpart!==h.id ||
    Object.values(w.pacts || {}).some(t=>t.accepted && t.type==='vassal' && t.to===h.id);
}
export function subject(w,h,c,l,type) {
  const {rules:r,players}=w.north, p=players[h.id];
  if (!Object.hasOwn(forms,type) || protectedElsewhere(w,h,c) || !live(w,c))
    throw Error('Клан уже связан обязательством. Подчинение невозможно.');
  c.lord=h.id;
  c.subject=type;
  c.pledge={since:w.tick,next:w.tick+r.dailyDuty,paid:0,ends:due(w,r.tributeDays*r.dailyDuty)};
  p.subjects.push(c.id);
  l.peace=c.pledge.ends;
  deed(w,h,'lord-'+c.id,forms[type]+' · '+c.name+' (ИИ).',c.k);
  shift(w,h,c,forms[type]+' до конца срока.',type==='protector'?0:-10,0,-10);
}
function release(w,h,c,l,why,bonus) {
  const p=w.north.players[h.id];
  p.subjects=p.subjects.filter(id=>id!==c.id);
  const served=c.pledge.paid>0;
  delete c.lord;
  delete c.subject;
  delete c.pledge;
  l.truce=due(w,w.north.rules.truce);
  l.peace=l.truce;
  const delta=bonus && served && !l.released?w.north.rules.releaseBonus:bonus?0:-15;
  if (bonus) l.released=true;
  shift(w,h,c,why,delta,bonus?0:-15,-5);
}
export function domainTick(w,h,c,l) {
  if (c.lord!==h.id) return;
  const a=c.pledge,r=w.north.rules;
  if (!live(w,c) || l.war) return release(w,h,c,l,'Подчинение расторгнуто.',false);
  if (w.tick>=a.next) {
    if (c.subject==='protector') {
      const patrol=ownedCompanies(w,h.id).some(u=>u.supply && distance(u.k,c.k)<=2);
      if (!patrol) return release(w,h,c,l,'Гарнизон не прибыл. Договор о защите расторгнут.',false);
      c.guardUntil=due(w,r.defenceHours);
      shift(w,h,c,'Гарнизон обеспечил защиту поселения.',a.paid?0:10,5,-5);
    } else {
      const qty=Math.max(0,Math.floor(Math.min(c.subject==='annex'?r.tribute*2:r.tribute,
        c.stock.silver*.1,capacityOf(w,h).silver-h.stock.silver)));
      if (qty && !h.arrival?.boostPercent) {
        pay(c,h,'silver',qty);
        tell(w,h,'Владение · '+c.name+' (ИИ). Серебро +'+qty+'.',c.k,c);
      } else tell(w,h,'Дань не взыскана. Нет свободных средств или действует поддержка высадки.',c.k,c);
    }
    a.paid++;
    a.next+=r.dailyDuty;
  }
  if (w.result || w.tick>=a.ends) release(w,h,c,l,'Срок договора окончен. Клан свободен.',true);
}

export function diplomacyView(x,c,l,v) {
  const {w,h,r,choice}=x;
  const own=c.lord===h.id;
  const locks=allowed(x,c,l);
  const papers=Object.keys(parties).filter(t=>l[t]>w.tick).map(t=>parties[t]+' · '+(l[t]-w.tick)+' ч.');
  if (own) papers.unshift(forms[c.subject]+' · '+(c.pledge.ends-w.tick)+' ч.');
  if (l.contract) papers.push('Поставки · '+l.contract.left);
  if (l.hire) papers.push('Наём · '+(l.hire.until-w.tick)+' ч.');
  if (papers.length) {
    v.status+=' · '+papers.join(', ');
    v.hasAgreement=true;
  }
  if (l.war) return;
  function add(id,label,fields,run) {
    v.actions.push(choice(c.id+'/diplomacy/'+id,{id,group:'pacts',label,...fields},run,
      [c.lord,c.subject,l.peace,l.alliance,l.pass].join('-')));
  }
  if (own) {
    const a=c.pledge;
    add('release','Освободить клан',{until:a.ends,detail:forms[c.subject]+'. Следующая проверка через '+(a.next-w.tick)+' ч.',
      effect:'Дань и обязательства прекращаются. За первое освобождение после суток службы отношение +'+r.releaseBonus+'.'},
    ()=>release(w,h,c,l,'Свобода возвращена досрочно.',true));
    return;
  }
  if (c.lord) return;
  const friends=l.relation>=r.friendship;
  const ally=l.relation>=r.allied && l.trust>=50;
  if (!(l.peace>w.tick)) add('peace','Предложить мир',{cost:'2 влияния',effect:'Запрет нападений на '+r.pact+' ч.',
    disabled:locks || h.accounts.influence<2 && 'Накопите 2 влияния в столице.' ||
      l.relation< -20 && 'Восстановите отношения через переговоры и помощь.'},()=>{
    h.accounts.influence-=2;
    l.peace=due(w,r.pact);
    shift(w,h,c,'Соглашение о мире.',5,5,-15);
  });
  if (!(l.pass>w.tick)) add('pass','Право прохода',{effect:'Прокладка дорог через владения клана и мир на '+r.passHours+' ч.',
    disabled:locks || !friends && 'Нужно отношение от +21. Предложите помощь.'},()=>{
    l.pass=due(w,r.passHours);
    shift(w,h,c,'Открыт проход через земли.',0,5,-5);
  });
  if (!(l.alliance>w.tick)) add('alliance','Оборонительный союз',{cost:r.allianceCost+' влияния',
    effect:'Оборона +4 против набега и торговля по справедливой цене на '+r.pact+' ч.',
    disabled:locks || !ally && 'Нужно отношение от +61 и доверие от 50. Выполните поручения.' ||
      h.accounts.influence<r.allianceCost && 'Накопите влияние в столице.'},()=>{
    h.accounts.influence-=r.allianceCost;
    l.alliance=due(w,r.pact);
    shift(w,h,c,'Союзники разделят оборону.',10,5,-10);
    deed(w,h,'alliance','Дипломат · первый оборонительный союз.',c.k,16);
  });
  const denied=locks || l.truce>w.tick && 'Дождитесь окончания перемирия после освобождения.' || protectedElsewhere(w,h,c) && 'Нужно свободное независимое поселение.' ||
    w.tick+r.dailyDuty>=finalTick(w) && 'До конца сезона меньше суток.';
  add('vassal','Предложить вассалитет',{terms:'До '+r.tribute+' серебра в сутки, максимум '+r.tributeDays+' выплат.',
    cost:'10 влияния',disabled:denied || !ally && 'Нужно отношение от +61 и доверие от 50.' ||
      h.accounts.influence<10 && 'Накопите 10 влияния в столице.'},()=>{
    subject(w,h,c,l,'vassal');
    h.accounts.influence-=10;
  });
  add('protector','Взять под защиту',{effect:'Торговые цены без надбавки до '+r.tributeDays+' суток.',
    terms:'Каждые сутки нужна дружина с припасами в радиусе двух гексов. За срыв доверие −15.',
    disabled:denied || !friends && 'Нужно отношение от +21. Выполните поручение.'},()=>subject(w,h,c,l,'protector'));
  if (!l.apology && l.relation<0) add('apology','Принести извинения',{group:'talk',cost:'5 влияния',effect:'Отношение +20, напряжённость −25.',
    disabled:h.accounts.influence<5 && 'Накопите 5 влияния в столице.'},()=>{
    h.accounts.influence-=5;
    l.apology=true;
    shift(w,h,c,'Извинения приняты.',20,5,-25);
  });
}
