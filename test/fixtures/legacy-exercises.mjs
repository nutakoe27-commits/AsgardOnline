import {
  league,
  enlist,
  trainingRealm,
  command,
  advanceLeague,
  score,
  snapshotLeague,
  previewMove,
  pantheons, founders, followers, enhancers, openLandingReserve,
  deliverSupply
} from '../../public/league-engine.mjs';
import { STEP, HOUR, col, row, tile } from '../../public/league-map.mjs';
import { titleOf } from '../../public/league-council.mjs';

// Each exercise starts from a reproducible local position; it never sends a season order.
const exercise = (group, title, scene, briefing, prompt, action, script) => ({
  group, title, scene, briefing, prompt, action, script,
  run(position) {
    const lesson = startExercise(this, position);
    while (!lesson.done) lesson.confirm();
    return lesson.result;
  }
});

// A script stops before each player order. Only confirmation advances the simulation.
// The same sequence is replayed against its original practice fixture on resume.
export function startExercise(lesson, position) {
  const sequence = lesson.script(position);
  let next = sequence.next();
  return {
    get done() { return next.done; },
    get order() { return next.done ? null : next.value; },
    get result() { return next.done ? next.value : ''; },
    confirm() {
      if (next.done) return;
      const { action, ...params } = next.value;
      if (action) position.issue(action, params);
      next = sequence.next();
    }
  };
}
const question = (group, title, scene, briefing, prompt, options, correct, explanation) => ({
  group,
  title,
  scene,
  briefing,
  prompt,
  options,
  correct,
  explanation
});

function* appoint({city,unit}) {
  yield { action:'governor', id:city.k,name:'food' };
  const soldier = unit('Warrior');
  yield { action:'garrison', id:city.k,unit:soldier.id };
  return soldier;
}
const syllabus = [
  exercise(
    'Высадка',
    'Основать первый город',
    'landing',
    'Поселенец и воин высаживаются вместе. Воин может охранять гражданский отряд на одной земле. Для города нужна свободная суша минимум в четырёх переходах от другого города.',
    'На карте выбран поселенец. Основываем столицу там, где он стоит.',
    'Основать Хедебю',
    function*({ w, h, unit }) {
      yield { action:'found', id: unit('Settler').id, name: 'Хедебю' };
      return (
        'Хедебю основан. Поселенец стал первым жителем, а воин остался охранять город. Очки дома: ' +
        score(w, h).total +
        '.'
      );
    }
  ),
  exercise(
    'Высадка',
    'Разведка и очередь марша',
    'landing',
    'Касание земли открывает её описание. Для перемещения выбери отряд, отдай приказ и подтверди маршрут. Стрелка показывает путь и время прибытия. Базовый шаг в длинной лиге занимает пять минут.',
    'Задай воину две точки. Учебные часы сразу пройдут до первой остановки.',
    'Сделать первый переход',
    function*({ w, h, unit }) {
      const u = unit('Warrior'),
        first = tile(col(u.k) + 1, row(u.k));
      yield { action:'marchRoute', id: u.id, stops: [first, tile(col(u.k) + 2, row(u.k))] };
      advanceLeague(w, u.due);
      return 'Воин на первой точке. Вторая остаётся в очереди. Дом разведал земель: ' + h.known + '.';
    }
  ),
  {...question('Высадка','Вид карты','realm',
    'Флажок «Детализированная графика» переключает вид карты между рисунком и схемой. Земли, отряды и границы в обоих видах одинаковы. Выбор сохраняется на этом устройстве.',
    'Попробуй переключатель на учебной карте. Что он меняет?', ['Оформление мира','Дальность разведки','Скорость марша'],0,
    'Открой «Настройки» в главном меню, в Совете дома или через шестерёнку на карте.'), mapStyle:true},
  exercise('Высадка','Снарядить первую экспедицию','landing',
    'В первые двое игровых суток столица может один раз снарядить рабочего или разведчика. Разведка помогает быстро найти переправу и рынок.',
    'Основать столицу и снарядить разведчика.','Снарядить экспедицию',function*(p) {
      yield { action:'found', id:p.unit('Settler').id,name:'Ладога' };
      yield { action:'outfit', id:p.h.cities[0],name:'Scout' };
      p.focus = p.unit('Scout').k;
      return 'Разведчик готов к первому приказу. Дом получил 15 золота на экспедицию.';
    }),
  exercise('Высадка','Самостоятельная разведка','valley',
    'Авторазведка распределяет разведчиков вокруг земель дома. Открытая земля остаётся видна после их ухода вместе с войсками и городами.',
    'Отправь разведчика к краю тумана.','Начать авторазведку',function*(p) {
      const scout = p.unit('Scout');
      yield { action:'autoExplore', id:scout.id };
      advanceLeague(p.w,scout.due);
      p.focus = scout.k;
      return 'Первый переход выполнен. Следующий участок разведчик выберет самостоятельно.';
    }),
  exercise('Долина','Два пути к рынку','valley',
    'У соседей общий речной брод. Переправа ускоряет вход и выход каравана. Рудничный посёлок даёт железо и очки, а вольный рынок меняет зерно на золото и влияние.',
    'Сравни платный путь и свободный обход до одного вольного рынка.','Сравнить маршруты',function*(p) {
      const goal = p.w.tradeLesson.market, wagon = p.unit('Caravan');
      yield { k:goal };
      const plan = kind => previewMove(p.w,'practice',wagon.id,goal,kind);
      const fast = plan('caravan'), free = plan('freeCaravan');
      p.focus = snapshotLeague(p.w,'practice').me.valley.find(v=>v.name==='Переправа').k;
      return 'Быстрый путь — ' + (fast.ms/60000).toLocaleString('ru') + ' игровых мин., сборы ' + fast.toll + ' зол. Обход — ' + (free.ms/60000).toLocaleString('ru') + ' мин., сборы ' + free.toll + ' зол.';
    }),
  exercise('Долина','Донесение с рубежа','valley',
    'Разведчику можно назначить открытый пост. Дозор замечает чужие войска в двух переходах и отличает мирного соседа от врага. В Совете дома оно открывает место на карте.',
    'Выставь дозор у границы. В этой тренировке сосед объявит войну.','Выставить дозор',function*(p) {
      const scout = p.unit('Scout');
      yield { action:'observe', id:scout.id,k:scout.k };
      command(p.w,p.w.houses[1],{action:'war',seat:p.h.seat});
      const report = p.h.dispatches.findLast(v=>v.kind==='sighting');
      p.focus = report.k;
      return report.text;
    }),
  exercise('Долина','Защита переправы','valley',
    'Наместник управляет одним боевым отрядом на дом. Назначь ему воина в своём городе, выбери «Держать переправу» и подтверди пост на карте.',
    'Отправь воина на свободную переправу.','Занять переправу',function*(p) {
      const soldier = yield* appoint(p);
      const k = snapshotLeague(p.w,'practice').me.valley.find(v=>v.name==='Переправа').k;
      const plan = previewMove(p.w,'practice',soldier.id,k,'holdFord');
      yield { action:'holdFord', id:soldier.id,k };
      advanceLeague(p.w,plan.arrival);
      p.focus = soldier.k;
      return 'Воин укрепился у брода. Владелец переправы — ' + p.w.houses[p.w.fords[k]-1].name + '.';
    }),
  exercise('Долина','Прикрытие поселенца','valley',
    'Выбери поселенца на карте в поручениях наместника. Гарнизонный отряд идёт за ним по разведанной суше. Вражеские войска должны одолеть охрану, чтобы захватить поселенца.',
    'Посади охрану на одну землю с поселенцем.','Назначить охрану',function*(p) {
      const soldier = yield* appoint(p), ward = p.unit('Settler');
      yield { action:'coverSettler', id:soldier.id,k:ward.k,ward:ward.id };
      advanceLeague(p.w,STEP);
      yield { action:'move', id:ward.id,k:tile(col(ward.k)-1,row(ward.k)) };
      advanceLeague(p.w,ward.due);
      p.focus = ward.k;
      return 'Поселенец совершил переход вместе с охраной. Оба стоят на одной земле.';
    }),
  exercise('Долина','Отход при угрозе','valley',
    'Укажи землю для передового поста. При появлении угрозы рядом охрана вернётся в город наместника. Если бой уже начался, обычный отход стоит здоровья.',
    'Поставь пост у соседней заставы, затем посмотри, куда отряд вернётся после объявления войны.','Проверить отход',function*(p) {
      const soldier = yield* appoint(p), k = tile(col(p.city.k)+4,row(p.city.k));
      yield { action:'fallBack', id:soldier.id,k };
      advanceLeague(p.w,6*STEP);
      command(p.w,p.w.houses[1],{action:'war',seat:1});
      const rival = p.w.houses[1];
      command(p.w,rival,{action:'move',id:rival.units[0],k:tile(col(p.city.k)+6,row(p.city.k))});
      advanceLeague(p.w,14*STEP);
      p.focus = soldier.k;
      if (soldier.k !== p.city.k) throw Error('Гарнизон ещё в пути к городу.');
      return 'Гарнизон вернулся в '+p.city.name+'.';
    }),
  exercise('Долина','Обойти соседний дом','valley',
    'В рейтинге сезона видно, сколько очков отделяет тебя от ближайшего соперника. Подсказки учитывают текущие города, исследования и сохранённые после потерь очки.',
    'Открой расчёт для учебного дома.','Сравнить очки',function*(p) {
      yield {};
      const target = snapshotLeague(p.w,'practice').me.rankGoal;
      return 'Чтобы обойти дом «'+target.rival.name+'», нужно '+target.gap+' очк. '+target.goals[0].title+' · +'+target.goals[0].gain+'.';
    }),
  exercise(
    'Город',
    'Распределить жителей',
    'realm',
    'Жители обрабатывают городские земли. Еда поддерживает жителей и рост, производство двигает очередь, золото пополняет казну. На экране города можно закрепить работника на земле или назначить специалиста в здание со свободным местом.',
    'Переключи столицу с еды на производство. Город перераспределит свободных жителей.',
    'Назначить приоритет',
    function*({ city }) {
      yield { action:'focus', id: city.k, name: 'production' };
      return (
        'В городе ' +
        city.name +
        ' теперь приоритет производства. Закреплённые вручную рабочие места сохраняются.'
      );
    }
  ),
  exercise(
    'Город',
    'Пополнить очередь',
    'realm',
    'Город выполняет до шести заказов по очереди. Здания меняют доход, военные отряды появляются на свободном участке. Ускорить обычный заказ можно за золото. Чудеса строятся обычным ходом и повышают счёт.',
    'Поставь лучника последним в очередь столицы.',
    'Заказать лучника',
    function*({ city }) {
      yield { action:'queue', id: city.k, name: 'Archer' };
      return 'Очередь столицы: ' + city.queue.map(titleOf).join(' → ') + '.';
    }
  ),
  exercise(
    'Город',
    'Рабочие, ресурсы и дороги',
    'realm',
    'На земле с ресурсом есть бонус к урожаю. Подходящее улучшение рабочего раскрывает дополнительную отдачу и может подключить ресурс к запасам. Дороги соединяют города и помогают караванам.',
    'Рабочий уже стоит на ферме. Проложи дорогу на той же земле и промотай строительство.',
    'Построить дорогу',
    function*({ w, unit }) {
      const u = unit('Worker');
      yield { action:'work', id: u.id, name: 'Road' };
      advanceLeague(w, u.due);
      return 'Дорога готова. На этой земле сохранилась ' + titleOf(w.works[u.k].improvement) + '.';
    }
  ),
  exercise(
    'Город',
    'Расширить владения',
    'realm',
    'Граница города растёт с накоплением культуры. Соседнюю свободную землю можно купить раньше за 35 золота. Назначай на приобретённые земли жителей, чтобы использовать их доход.',
    'Купи свободную землю у границы столицы.',
    'Присоединить землю',
    function*({ w, h, city }) {
      yield {};
      const target = snapshotLeague(w, 'practice').me.cities[0].buy[0];
      yield { action:'buyLand', id: city.k, k: target };
      return (
        'Владения расширены. Земель у города — ' +
        city.land.length +
        ', в казне ' +
        Math.floor(h.gold) +
        ' золота.'
      );
    }
  ),
  exercise('Город','План работы артели','realm',
    'В плане поручений можно указать несколько работ подряд. Артель переходит к следующей земле, когда заканчивает предыдущую работу.',
    'Закажи дорогу на ферме и переход на соседнюю землю.','Составить план',function*(p) {
      const worker = p.unit('Worker');
      const jobs = [[worker.k,'work','Road'],[worker.k+1,'move',undefined]];
      for (const [k,kind,name] of jobs) {
        const plan = previewMove(p.w,'practice',worker.id,k,'task');
        const choice = plan.choices.find(v => v.kind===kind && v.name===name);
        yield { action:'queueTask', id:worker.id,k,kind,name,from:plan.from,mark:choice.mark };
      }
      advanceLeague(p.w,worker.due);
      p.focus = worker.k;
      return 'Дорога готова. Рабочий начал следующий переход из очереди.';
    }),
  exercise('Развитие','Очередь исследований','realm',
    'Выбери технологию в дереве науки и добавь её в план. Дом поставит необходимые открытия перед целью и продолжит исследования во время твоего отсутствия.',
    'Добавь строительство в научный план.','Запланировать открытия',function*(p) {
      yield { action:'researchPlan', name:'Construction' };
      return [p.h.target,...p.h.researchQueue].map(titleOf).join(' → ');
    }),
  exercise(
    'Развитие',
    'Открыть технологию',
    'realm',
    'Выбирай цели в дереве науки. Исследованные предшественники открывают новые отряды, здания и улучшения. Технологии более поздних эпох расширяют доступные приказы.',
    'В учебной столице уже изучена добыча руды. Выбери каменную кладку.',
    'Изучать каменную кладку',
    function*({ h }) {
      yield { action:'research', name: 'Masonry' };
      return (
        'Исследование выбрано: ' +
        titleOf(h.target) +
        '. Накопленная наука пойдёт на него при расчёте дохода.'
      );
    }
  ),
  exercise(
    'Развитие',
    'Принять пантеон',
    'realm',
    'Культура оплачивает общественные институты с постоянными эффектами. Вера позволяет выбрать пантеон, основать и развить религию. Миссионеры распространяют её в других городах.',
    'Потрать 10 веры на первый пантеон учебного дома.',
    'Принять пантеон',
    function*({ h }) {
      yield { action:'pantheon', name: pantheons[0] };
      return 'Пантеон «' + titleOf(h.religion) + '» принят. Осталось веры: ' + h.faith + '.';
    }
  ),
  question(
    'Развитие',
    'Институты и великие люди',
    'realm',
    'В окне институтов видны ветви, условия и стоимость в культуре. Специалисты зданий производят очки великих людей. Великий человек может выполнить особое действие или создать своё улучшение на подходящей земле.',
    'Как открыть доступный институт?',
    ['Потратить веру', 'Потратить культуру', 'Потратить производство'],
    1,
    'Культура оплачивает институт. Веру можно сохранить для религиозных действий.'
  ),
  exercise(
    'Торговля',
    'Отправить караван',
    'trade',
    'Рабочий может проложить тракт. Караван перевозит груз, а сопровождение прикрывает его. Перед отправкой сравни время, залог и пошлины. Вольный рынок принимает торговые поездки.',
    'Отправь караван к рынку по экономному маршруту и проверь, что он в пути.',
    'Отправить к рынку',
    function*({ w, unit }) {
      const u = unit('Caravan');
      yield { action:'freeCaravan', id: u.id, k: w.tradeLesson.market };
      return 'Караван вышел к вольному рынку. До доставки груз находится в пути.';
    }
  ),
  exercise(
    'Торговля',
    'Договориться о транзите',
    'trade',
    'С другими домами можно заключать мир, открывать границы, обмениваться ресурсами и предлагать торговые условия. Предложенные условия вступают в силу после согласия партнёра.',
    'Предложи соседнему дому проход с пошлиной 3 золота и разреши охрану.',
    'Предложить транзит',
    function*({ w }) {
      yield { action:'transit', seat: 2, fee: 3, guard: true };
      command(w, w.houses[1], { action: 'acceptTransit', seat: 1 });
      return 'Учебный сосед принял предложение. Теперь его караваны могут пользоваться этим разрешением.';
    }
  ),
  exercise(
    'Торговля',
    'Вольные дома и влияние',
    'trade',
    'У независимого города есть совет. Посольства повышают влияние. Для заявки на покровительство нужно набрать минимум 60 и опередить соперников. Совет может поручить защиту от лагеря.',
    'Отправь посольство в разведанный вольный город за 50 золота.',
    'Направить посла',
    function*({ w, h }) {
      const k = w.tradeLesson.market;
      yield { action:'envoy', k };
      return (
        'Отношения с советом: ' +
        h.minor[k] +
        ' влияния. В казне осталось ' +
        Math.floor(h.gold) +
        ' золота.'
      );
    }
  ),
  exercise(
    'Торговля',
    'Занять рудничный посёлок',
    'landing',
    'У рудничного посёлка есть своя земля. Боевой отряд занимает её при прибытии. Владение даёт железо и одно очко за каждый полный игровой час непрерывного контроля. Соперник может отобрать посёлок.',
    'Доведи воина до рудника и пропусти первый час владения.',
    'Занять рудник',
    function*({ w, h, unit }) {
      const mine = tile(col(h.home) + 5, row(h.home) + 1);
      yield { action:'move', id: unit('Warrior').id, k: mine };
      advanceLeague(w, w.now + 8 * STEP);
      advanceLeague(w, w.villages[mine].since + HOUR);
      return 'Посёлок принадлежит дому. Начислено очков за владение: ' + h.villagePoints + '.';
    }
  ),
  exercise(
    'Война',
    'Начать полевой бой',
    'skirmish',
    'После приказа атаки бой повторяется до гибели отряда или отмены. Лучники ведут огонь с расстояния и перезаряжаются. Гражданских можно пленить, когда враг больше их не прикрывает.',
    'Два воина стоят рядом. Атакуй охрану поселенца и посмотри на здоровье после первого обмена ударами.',
    'Атаковать охрану',
    function*({ w }) {
      const u = w.units[w.drill.attacker],
        v = w.units[w.drill.defender];
      yield { action:'move', id: u.id, k: v.k };
      advanceLeague(w, w.now + STEP);
      return (
        'Здоровье атакующего: ' +
        u.hp +
        '. Здоровье защитника: ' +
        v.hp +
        '. Следующий раунд состоится автоматически, пока бой продолжается.'
      );
    }
  ),
  exercise(
    'Война',
    'Прикрыть отступление',
    'withdrawal',
    'Атакующий может отменить атаку. Защитник выбирает отход на доступную соседнюю землю и теряет часть здоровья. Поселенцы и рабочие без охраны уязвимы.',
    'Противник вступает в бой. Выведи своего воина из схватки.',
    'Отойти из боя',
    function*({ w, h }) {
      const u = w.units[w.drill.attacker],
        v = w.units[w.drill.defender];
      command(w, w.houses[0], { action: 'move', id: u.id, k: v.k });
      advanceLeague(w, w.now + STEP);
      const exit = snapshotLeague(w, 'practice').me.units.find((x) => x.id === v.id).combat.exits[0];
      yield { action:'retreat', id:v.id, k:exit };
      return 'Отряд вышел из боя. После отхода у него ' + v.hp + ' здоровья.';
    }
  ),
  exercise(
    'Война',
    'Оборонять столицу',
    'defense',
    'Пехота удерживает осаду, лучники и катапульты помогают огнём. Защитник может вести обстрел из города. После потери столицы другой город принимает её роль. Разгромленный дом получает одну новую высадку с нулевым счётом.',
    'Вражеский мечник стоит у стен. Выстрели гарнизоном по осадному отряду.',
    'Приказать обстрел',
    function*({ w, city }) {
      const enemy = Object.values(w.units).find((u) => u.type === 'Swordsman');
      yield { action:'bombard', id: city.k, k: enemy.k };
      return (
        'Гарнизон открыл огонь. У осаждающего отряда ' +
        enemy.hp +
        ' здоровья. Город ждёт следующего выстрела.'
      );
    }
  ),
  question(
    'Война',
    'Лагеря, рейды и ветераны',
    'skirmish',
    'Лагеря отправляют налётчиков. Прикрывай границу отрядами и уничтожай источник новых рейдов. Ветераны накапливают опыт для повышений. Технологии, золото и снаряжение позволяют модернизировать подходящие части.',
    'Как надолго убрать угрозу новых рейдов из ближайшего лагеря?',
    ['Уничтожить лагерь', 'Отозвать рабочего', 'Сменить приоритет столицы'],
    0,
    'После разгрома лагерь перестаёт отправлять налётчиков. Накопленный опыт открывает отрядам новые повышения.'
  ),
  question(
    'Поздняя игра',
    'Разведка и экспедиция',
    'realm',
    'Печатный пресс открывает шпионаж в разведанных городах. Поздние технологии дают авиацию и космические части. Для экспедиции доставь в столицу и собери шесть частей, включая три ускорителя.',
    'Что даст завершённая экспедиция в лиге?',
    ['Сезон сразу завершится', 'Дом получит 10 очков будущего', 'Откроется вторая высадка'],
    1,
    'Экспедиция даёт очки будущего. Остальные дома продолжают игру до общего финиша.'
  ),
  exercise(
    'Поздняя игра',
    'Снабдить город',
    'realm',
    'Ежедневный вход пополняет общий запас. Поздняя высадка и задания дают отдельный резерв до конца сезона. Открой свой город и нажми «Снабжение». Из общего запаса доступна одна активация в сутки, резерв можно расходовать сразу.',
    'Посмотри, как учебные припасы изменяют амбар. Твой сетевой запас останется цел.',
    'Добавить припасы',
    function*({ w, h, city }) {
      yield { k:city.k };
      deliverSupply(w, h, city, 'food');
      return (
        'Запас еды города вырос на 8 и теперь равен ' +
        city.food +
        '. Население проверит условия роста при следующем сборе.'
      );
    }
  ),
  exercise('Город', 'Управлять очередью построек', 'realm',
    'Город строит первый проект в очереди. Ожидающие заказы можно переставлять местами, а ненужный заказ можно снять.',
    'Поставь два отряда в конец очереди. Затем передвинь разведчика вперёд и сними заказ на лучника.', 'Изменить очередь',
    function*({city}) {
      yield { action:'queue', id:city.k, name:'Archer', append:true };
      yield { action:'queue', id:city.k, name:'Scout', append:true };
      yield { action:'moveBuild', id:city.k, slot:2, to:1, expected:[...city.queue] };
      yield { action:'cancelBuild', id:city.k, slot:2, expected:[...city.queue] };
      return 'После рабочего город подготовит разведчика. Очередь — ' + city.queue.map(titleOf).join(' → ') + '.';
    }),
  exercise('Город', 'Резерв поздней высадки', 'realm',
    'Дом, вошедший с четвёртого дня сезона, выбирает набор в снабжении своего города. Гильдия мастеров покрывает половину стоимости двух разных проектов.',
    'Твой учебный дом получил право на набор. Выбери мастеров и используй помощь для текущего заказа.', 'Применить помощь мастеров',
    function*({w,h,city}) {
      openLandingReserve(w,h,w.start+3*24*HOUR);
      city.prod = 0;
      yield { action:'reserve', id:city.k, kind:'masters' };
      yield { action:'reserve', id:city.k, kind:'project', project:city.queue[0] };
      return 'В первый проект вложено ' + city.prod + ' производства. У мастеров осталась помощь для другого проекта.';
    }),
  exercise('Развитие', 'Открытие великого учёного', 'realm',
    'Великий учёный может разово принести науку всему дому. После особого действия он покидает карту.',
    'В учебном городе уже появился великий учёный. Выбери его и потрать на открытие.', 'Совершить открытие',
    function*({h,unit}) {
      const scholar = unit('Warrior');
      scholar.type = 'Great Scientist';
      yield { action:'great', id:scholar.id };
      return 'Учёный принёс 160 науки. Новый запас дома — ' + h.science + '.';
    }),
  exercise('Торговля', 'Научное соглашение', 'trade',
    'Два мирных дома с технологией «Образование» могут вложить по 50 золота в совместное исследование. Оба должны согласиться.',
    'Предложи соглашение соседнему дому. В этом задании он готов участвовать.', 'Предложить научное соглашение',
    function*({w,h}) {
      const other = w.houses[1];
      for (const house of [h,other]) { house.tech.push('Education'); house.gold = 100; }
      yield { action:'agreement', seat:other.seat };
      command(w,other,{action:'agreement',seat:h.seat});
      return 'Договор принят. Дома оплатили совместное исследование. Награда ожидается через 24 игровых часа.';
    }),
  exercise('Война', 'Повысить ветерана', 'realm',
    'За бои отряд получает опыт. Когда накоплено 10 опыта, доступно повышение. Раненый ветеран может потратить его на немедленное лечение.',
    'Выбери раненого воина. Выдай ему повышение для восстановления здоровья.', 'Вылечить за опыт',
    function*({unit}) {
      const veteran = unit('Warrior');
      veteran.hp = 40; veteran.xp = 10;
      yield { action:'promote', id:veteran.id, name:'Heal Instantly' };
      return 'Здоровье воина выросло до ' + veteran.hp + '. Опыт израсходован.';
    }),
  exercise('Развитие', 'Учёные в городе', 'realm',
    'В университете горожанин может стать учёным. Он перестанет работать на земле и будет приносить науку и очки великого учёного.',
    'В этой столице уже есть университет. Назначь одного учёного.', 'Назначить учёного',
    function*({city}) {
      city.buildings.push('University');
      yield { action:'specialist', id:city.k, name:'Scientist', count:1 };
      return 'В университете занят один стол. Доход города теперь учитывает работу специалиста.';
    }),
  exercise('Развитие', 'Культура и институты', 'realm',
    'Культура накапливается для всего дома. Открытие института расходует её и даёт постоянное преимущество.',
    'Выбери доступный институт для своего дома.', 'Принять институт',
    function*({w,h}) {
      h.culture = 180;
      const name = snapshotLeague(w,'practice').me.policiesAvailable[0];
      yield { action:'policy', name };
      return 'Принят институт «' + titleOf(name) + '». Осталось культуры — ' + h.culture + '.';
    }),
  exercise('Развитие', 'Основать и укрепить религию', 'realm',
    'Пантеон даёт первое верование. Затем город может стать священным, а накопленная вера позволит усилить религию.',
    'В учебном доме накоплена вера для трёх последовательных решений.', 'Основать религию',
    function*({h,city}) {
      h.faith = 260;
      yield { action:'pantheon', name:pantheons[0] };
      yield { action:'religion', id:city.k, label:'Путь Ясеня', name:founders[0], follower:followers[0] };
      yield { action:'enhance', name:enhancers[0] };
      return 'Священный город — ' + city.name + '. Религия получила верование «' + titleOf(h.creed.enhancer) + '».';
    }),
  exercise('Торговля', 'Мир и открытые границы', 'realm',
    'Мир прекращает войну, а отдельный договор открывает границы. Оба предложения должны принять два дома.',
    'Договорись с Домом Ворона. В этом задании сосед ответит на каждое предложение.', 'Предложить мир',
    function*({w,h}) {
      const other = w.houses[1];
      yield { action:'peace', seat:other.seat };
      command(w,other,{action:'peace',seat:h.seat});
      yield { action:'borders', seat:other.seat };
      command(w,other,{action:'borders',seat:h.seat});
      return 'Война окончена. Оба дома приняли договор об открытых границах.';
    }),
  exercise('Война', 'Выстрел и перезарядка', 'siege',
    'Пехота удерживает город в осаде. Катапульта поддерживает её с расстояния. После залпа расчёту нужно время до следующего выстрела.',
    'Выбери осаждённый город и прикажи катапульте стрелять.', 'Открыть огонь',
    function*({w,unit}) {
      const cat = unit('Catapult'), k = w.houses[1].cities[0];
      yield { action:'attack', id:cat.id, k };
      advanceLeague(w,STEP);
      return 'Залп сделан. До следующего выстрела — ' + Math.ceil((cat.reloadUntil-w.now)/60000) + ' игровых минут.';
    }),
  exercise('Война', 'Пленение беззащитного рабочего', 'skirmish',
    'Боевой отряд может захватить рабочего на соседней земле. Если с гражданским стоит вражеская охрана, сначала придётся одолеть её.',
    'В этом упражнении воин уже подошёл к рабочему. Выбери его землю и отдай приказ.', 'Захватить рабочего',
    function*({w,h}) {
      const warrior = w.units[w.drill.attacker], worker = Object.values(w.units).find(u=>u.owner!==h.seat && u.type==='Worker');
      yield { action:'move', id:warrior.id, k:worker.k };
      advanceLeague(w, w.now+8*STEP);
      return worker.owner===h.seat ? 'Рабочий перешёл в твой дом. Теперь ему можно поручить улучшение земли.' : 'Сверь положение отряда после перехода.';
    }),
  exercise('Война', 'Вторая высадка', 'defense',
    'После потери последнего города и поселенца дом может один раз вернуться в сезон. Очки начнут считаться заново.',
    'Посмотри исход осады. Затем используй право на новую высадку.', 'Посмотреть исход осады',
    function*(p) {
      yield { k:p.h.home };
      advanceLeague(p.w,9*HOUR);
      yield { action:'reland' };
      const house = p.w.houses[p.w.members.practice-1];
      p.focus = house.home;
      return 'Дом вернулся с поселенцем. Очки после высадки — ' + score(p.w,house).total + '.';
    }),
  exercise('Поздняя игра', 'Отправить шпиона', 'realm',
    'Печатный пресс открывает шпионаж. Для задания нужен уже разведанный город и свободный шпион.',
    'У дома уже есть печатный пресс. Назначь шпиона в столицу соседа.', 'Назначить шпиона',
    function*({w,h}) {
      h.tech.push('Printing Press');
      yield { action:'spy', k:w.houses[1].cities[0] };
      return 'Шпион на задании. Донесение ожидается через 12 игровых часов.';
    }),
  exercise('Поздняя игра', 'Завершить космическую экспедицию', 'realm',
    'Шесть доставленных в столицу частей приносят очки будущего. В учебной столице осталось собрать последний ускоритель.',
    'Выбери последнюю часть корабля и подтверди сборку.', 'Собрать ускоритель',
    function*({h,unit,city}) {
      h.ship = {'SS Cockpit':1,'SS Engine':1,'SS Stasis Chamber':1,'SS Booster':2};
      const part = unit('Warrior');
      part.type = 'SS Booster';
      yield { action:'assemble', id:part.id };
      return city.name + ' отправил экспедицию. Дом заработал 10 очков будущего и продолжает сезон.';
    }),
  question(
    'Поздняя игра',
    'Финиш и Зал славы',
    'realm',
    'Мидгард идёт 30 суток, Биврёст в десять раз быстрее и заканчивается за три. В обоих мирах учитываются города, население, земля, технологии, чудеса и очки будущего. Удержание рудничных поселений тоже приносит очки.',
    'Два дома набрали поровну очков к финишу. Кто выше?',
    ['Дом с большей казной', 'Дом, занявший место раньше', 'Оба делят место'],
    2,
    'При равных очках дома делят место. В Зале славы у каждой лиги своя десятка.'
  )
];

export const lessons = [...new Set(syllabus.map(lesson => lesson.group))]
  .flatMap(group => syllabus.filter(lesson => lesson.group === group));

export function coursePosition(index) {
  const { scene } = lessons[index];
  const w = scene === 'landing' ? league(0, 1, 33) : trainingRealm(0, scene);
  const h = scene === 'landing' ? enlist(w, 'practice', 'Дом Ясеня') : w.houses[w.members.practice - 1];
  return {
    w,
    h,
    city: w.cities[h.cities[0]],
    unit: (type) => h.units.map((id) => w.units[id]).find((u) => u.type === type),
    issue: (action, params) => command(w, h, { action, ...params })
  };
}
