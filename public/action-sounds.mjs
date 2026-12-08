// Instruments are mixed on the effects bus. Durations and delays are in seconds.
const instruments = {
  wood:   { modes: [[1,1],[2.71,.38],[4.2,.12]], decay:.09 },
  string: { modes: [[1,1],[2,.38],[3,.13],[4,.11]], decay:.36 },
  bronze: { modes: [[1,.8],[2.41,.45],[3.78,.18],[5.14,.09]], decay:.36 },
  bell:   { modes: [[1,.9],[2,.26],[3.01,.28],[4.18,.09]], decay:.58 },
  drum:   { modes: [[1,1],[1.53,.3],[2.16,.18]], decay:.23, bend:.77 },
  horn:   { modes: [[1,.86],[2,.49],[3,.25],[4,.12]], decay:.48, attack:.075 },
  brush:  { cutoff:1050, decay:.12 },
  air:    { cutoff:2800, decay:.18 }
};

// Each score is a handful of struck, blown or brushed sounds: instrument, Hz, onset, strength.
const scores = {
  tap: [['wood',460,0,.19]],
  page: [['brush',0,0,.23],['wood',440,.065,.13]],
  close: [['wood',345,0,.18],['brush',0,.022,.12]],
  land: [['wood',285,0,.24],['brush',0,.013,.095]],
  unit: [['wood',330,0,.22],['string',440,.04,.20]],
  march: [['brush',0,0,.19],['drum',120,.014,.40],['brush',0,.14,.16],['drum',141,.15,.26]],
  scout: [['air',0,0,.10],['string',392,.018,.29],['string',587,.13,.23]],
  guard: [['wood',205,0,.39],['bronze',240,.055,.22]],
  fight: [['air',0,0,.27],['bronze',392,.069,.41],['drum',111,.073,.4]],
  shot: [['string',207,0,.5],['air',0,.025,.34],['wood',290,.16,.34]],
  siege: [['wood',155,0,.4],['air',0,.06,.27],['drum',80,.18,.65],['brush',0,.20,.32]],
  build: [['wood',247,0,.43],['wood',311,.13,.35],['bronze',414,.15,.14]],
  muster: [['drum',104,0,.42],['horn',196,.045,.29]],
  city: [['wood',196,0,.28],['horn',220,.07,.31],['string',330,.28,.32]],
  study: [['brush',0,0,.13],['bell',440,.02,.23],['bell',554,.19,.18]],
  council: [['wood',196,0,.29],['string',294,.08,.32],['string',370,.19,.18]],
  faith: [['bell',330,0,.32],['bell',495,.18,.19]],
  trade: [['bronze',830,0,.25],['bronze',1050,.065,.20],['wood',330,.14,.18]],
  reward: [['string',392,0,.33],['bronze',494,.105,.23],['bell',587,.22,.26]],
  stop: [['wood',290,0,.25],['wood',205,.095,.24]],
  error: [['string',233,0,.29],['wood',165,.13,.33]],
  alarm: [['horn',196,0,.33],['horn',155,.22,.3]],
  accept: [['wood',330,0,.21],['string',440,.075,.22]]
};

const categories = {
  march: 'move march regroup marchRoute queueMove resumeTasks fallBack retreat',
  scout: 'autoExplore observe scout spy',
  guard: 'fort holdFord coverSettler garrison rest recover',
  fight: 'assault pillage war',
  shot: 'attack shoot shootCity',
  siege: 'bombard',
  build: 'queue moveBuild work improve district project assign excavate park',
  muster: 'outfit promote upgrade train refit',
  city: 'join reland resettle found',
  study: 'research researchPlan study plan',
  council: 'governor citizen specialist focus policy great greatWork assemble agreement envoy peace borders relation appoint heritage government liberate annex scoring nextChronicle',
  faith: 'pantheon religion enhance faithBuy spread foundFaith patron belief',
  trade: 'buyLand hurry hireCaravan tract caravan freeCaravan transit acceptTransit resumeLogistics trade acceptTrade gift acceptDeal sell purchase rush',
  reward: 'claimCouncil supply festival',
  stop: 'endDuty trimResearch cancelBuild stopExplore trimTasks dropWaypoint stop closeTransit cancelShipment cancel recall declineDeal'
};
const orderCues = new Map(Object.entries(categories).flatMap(([cue, actions]) =>
  actions.split(' ').map(action => [action, cue])
));

export function orderCue(order) {
  const action = order.action === 'queueTask' ? order.kind : order.action;
  return orderCues.get(action) || 'accept';
}

// Choose one relevant notification when several reports arrive in the same poll.
export function reportCue(before, after) {
  if (!before?.me || !after?.me || before.season.start !== after.season.start ||
      before.me.joined !== after.me.joined || before.me.seat !== after.me.seat) return;
  const seen = before.me.dispatchId || 0;
  const kinds = new Set((after.me.dispatches || []).filter(report => report.id > seen).map(r => r.kind));
  const impact = (after.impacts || []).find(hit => hit.at > before.season.now &&
    after.season.now - hit.at <= 20000 * (after.season.speed || 1));
  if (impact && !kinds.has('loss') && !kinds.has('siege')) return impact.ranged ? 'shot' : 'fight';
  for (const [kind, cue] of [
    ['loss','alarm'], ['siege','alarm'], ['combat','fight'], ['blocked','stop'],
    ['research','study'], ['build','build'], ['work','build'], ['sighting','scout'], ['march','march']
  ]) if (kinds.has(kind)) return cue;
}

let noise;
export function strike(context, bus, cue) {
  const now = context.currentTime + .006;
  for (const [name, hz, delay, level] of scores[cue] || scores.tap) {
    const instrument = instruments[name], start = now + delay;
    const envelope = context.createGain();
    envelope.connect(bus);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + (instrument.attack || .005));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + instrument.decay);
    if (instrument.cutoff) {
      if (!noise) {
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * .5), context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      const source = context.createBufferSource(), band = context.createBiquadFilter();
      source.buffer = noise;
      band.type = 'bandpass';
      band.frequency.value = instrument.cutoff;
      source.connect(band).connect(envelope);
      source.onended = () => { source.disconnect(); band.disconnect(); envelope.disconnect(); };
      source.start(start, Math.random() * .2, instrument.decay);
    } else {
      let remaining = instrument.modes.length;
      for (const [multiple, weight] of instrument.modes) {
        const osc = context.createOscillator(), partial = context.createGain();
        osc.frequency.setValueAtTime(hz * multiple, start);
        if (instrument.bend) osc.frequency.exponentialRampToValueAtTime(hz * multiple * instrument.bend, start + .1);
        partial.gain.value = weight;
        osc.connect(partial).connect(envelope);
        osc.onended = () => { osc.disconnect(); partial.disconnect(); if (!--remaining) envelope.disconnect(); };
        osc.start(start);
        osc.stop(start + instrument.decay);
      }
    }
  }
}
