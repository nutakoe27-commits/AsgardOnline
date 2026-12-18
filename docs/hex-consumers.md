# Карта зависимостей до перехода с e47d289

| Данные | Кто пишет | Кто читает и что проверяем |
|---|---|---|
| Земля, владение, видимость | kingdom-engine (foundHouse, advanceProject, occupy), kingdom-index, north-land, north-sites | plotRights, plotPlans, plotWork, inspectKingdomTile, north-council, kingdom-scout, kingdom-cartography. Общая занятость включает резервы и Север. Видимость проверяется до объяснений. |
| Здания и очередь | buildingPlan, queueProject, reviseCityQueue, advanceProject, kingdom-automation | buildingStorage, capacityOf, citySlots, growCity, projectTime, advanceArrivalStudy, набор, верфи, kingdom-war, north-raids, kingdom-trade, kingdom-season. Для потребителей наличия нужна проекция действующих зданий с повторами. |
| Рабочие | setWorkers, allocateFreeWorkers, recruit, takeLoss, демобилизация | freeWorkers, constructionPower, cityIncome, stockChange, resourceForecast, kingdomTick, tribute-rules, управление, налоги, договоры, solo-market. Запас и прогноз должны брать один и тот же результат. |
| Знания | kingdom-progress, queuedStudy, practise, kingdom-heroes, kingdom-arrival | kingdom-knowledge, kingdom-development, kingdom-hints, титулы, традиции, флот, набор, склады, снабжение, святилища, торговля. Не смешивать практику с мастерством. |
| Сохранение и выдача | solo-store, solo-engine, kingdom-store | серверный журнал, воспроизведение, контроль ревизии, просмотр без хода, анимации solo-ui, kingdom.mjs, midgard-scene и диорама. |
| Другие режимы | kingdom-store, north-sim, north-server, kingdom-match | Сетевой мир и обучение сохраняют правила. У самостоятельных кланов north-sim своя абстрактная экономика. Только реальные точки занимают землю. |

Исходные проверки solo и tribute — 50 из 50. Контрольная симуляция solo-balance — 20 ключей, 200 строк.
