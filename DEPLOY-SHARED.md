# Деплой рядом с Praktika на Ubuntu 26.04

На этом VPS порты 80 и 443 уже обслуживает `praktika-caddy-1`. Для игры используйте `compose.shared.yaml`: он запускает один сервис `asgard-online-game`, подключённый к существующей сети `praktika_default`. Порт 3000 доступен внутри сети Docker. У игры собственный том SQLite, лимит в половину ядра и 384 МБ памяти. HTTPS для обоих доменов обслуживает действующий Caddy. Команды ниже выполняются от `root` по SSH на VPS.

Для переезда с `attackdefence.online` используйте раздел о переносе ниже. Для последующих обновлений на том же адресе перейдите к разделу [«Обновления и откат»](#обновления-и-откат). Расписание по умолчанию начинается в 00:00 UTC дня первого запуска сезонной версии. Свой момент начала можно задать в переменной `ASGARD_SEASON_START` до первой сборки и запуска сервиса. Для даты обязательно укажите часовой пояс. После создания таблиц расписание хранится в томе игры.

## Перенос действующей игры на asgardmmo.online

Для существующего VPS со старым адресом `attackdefence.online` выполните весь блок в своей SSH-сессии. Записи DNS для `asgardmmo.online` и `admin.asgardmmo.online` должны указывать на VPS. Оставьте DNS старых имён на сервере, пока используете перенаправления.

```bash
cd /root/AsgardOnline &&
git switch main &&
git pull --ff-only origin main &&
python3 deploy/migrate-domain.py
```

Скрипт проверяет том работающего сервиса, сохраняет снимок SQLite и библиотеку выпусков в `~/asgard-backups/domain-…/`, собирает игровой образ и подключает новые домены к существующему Caddy. Если одно из имён уже явно закреплено в Caddy за другим проектом, команда остановится и укажет имя. Блоки старых доменов должны совпадать с конфигурацией, созданной установщиком Асгарда.

После получения сертификатов скрипт переключает игровой контейнер, проверяет главное меню, список миров и закрытый API CRM. Если эта проверка сорвётся, он возвращает предыдущий образ с прежним адресом CRM. Затем скрипт открывает установленный клиент всем игрокам, проверяет его идентификатор на публичном адресе и включает переадресацию старых ссылок с сохранением пути и параметров. Запись о публикации появится в CRM в разделе «Версии». Там же можно вернуть предыдущую схему раздачи. Запущенные сезоны и матчи сохраняют свою сборку правил.

На новом домене игроки и сотрудники входят с прежними учётными данными. Если прежний дом ещё гостевой, привяжите его к аккаунту на старом домене до переезда. Ранее сохранённый ключ дома также можно указать при регистрации на новом домене. Учебные партии и настройки браузера хранятся отдельно для каждого домена.

## CRM на отдельном поддомене

Для установки и обновления панели на `admin.asgardmmo.online` используйте [инструкцию и установщик CRM](CRM.md). Команда `restore-game.py` относилась к снятию прежней панели на пути `/admin`.

## 1. Проверить окружение и действующий сайт

```bash
# Проверить доступность инструментов.
git --version
python3 --version
docker compose version

# Проверить сеть, к которой подключён действующий Caddy.
docker network inspect praktika_default --format '{{.Name}}'

# Запомнить время старта контейнеров перед подключением игры.
docker inspect -f '{{.Name}} {{.State.StartedAt}}' praktika-caddy-1 praktika-app-1 praktika-worker-1 praktika-db-1 farmilka-game-1

# Ввести настоящий домен Praktika, затем сохранить его исходный HTTP-статус для сравнения.
read -r -p 'Домен действующего сайта Praktika (без https://): ' praktika_host
curl -sS -o /dev/null -w 'Praktika HTTP %{http_code}\n' "https://$praktika_host/"
```

Перед добавлением маршрута подтвердите, что текущие пользователи Praktika входят по другому домену. Если действующий сайт уже использует `asgardmmo.online`, выберите для игры отдельный поддомен и согласуйте его до шага 4.

Проверьте в DNS-панели запись `A` для корня `asgardmmo.online`: значение должно совпадать с публичным IPv4 VPS. Если опубликован `AAAA`, его IPv6 тоже должен вести на этот сервер. Записи домена Praktika уже настроены.

## 2. Скачать игру из main

Если копии ещё нет, клонируйте репозиторий под своей учётной записью с доступом к GitHub.

```bash
git clone --branch main --single-branch https://github.com/nutakoe27-commits/AsgardOnline.git "$HOME/AsgardOnline"
```

Для закрытого репозитория используйте [инструкцию для deploy key](DEPLOY.md#3-скачайте-main-с-github). Если копия уже есть, достаточно перейти в неё и получить обновление. Если `pull` сообщает об ошибке, разберите её до запуска следующих шагов.

```bash
cd "$HOME/AsgardOnline" &&
git switch main &&
git pull --ff-only origin main
```

## 3. Запустить и проверить только игру

Все команды Compose для этого VPS содержат `-f compose.shared.yaml`. Стандартный файл предназначен для отдельного сервера со свободными портами.

```bash
cd "$HOME/AsgardOnline" &&
docker compose -f compose.shared.yaml config --services &&
docker compose -f compose.shared.yaml up -d --build --no-deps --wait asgard-online-game &&
docker compose -f compose.shared.yaml ps
```

Список сервисов должен содержать только `asgard-online-game`, состояние игры — `healthy`. Проверьте внутренний маршрут из Caddy. Запрос читает стартовую страницу и не создаёт игрока.

```bash
docker exec praktika-caddy-1 wget -Y off -qO- http://asgard-online-game:3000/ | grep -o '<title>[^<]*'
```

Ожидается `<title>Асгард Онлайн — Главное меню`. Если это не так, сначала проверьте `docker compose -f compose.shared.yaml logs --tail=50 asgard-online-game`. До следующего шага конфигурация Praktika остаётся прежней.

## 4. Добавить домен в действующий Caddy

На VPS исходный файл смонтирован из `/opt/praktika/deploy/Caddyfile` в `/etc/caddy/Caddyfile`. Утилита определяет путь из bind mount, сверяет файл с активной конфигурацией, проверяет доступность игры, сохраняет резервную копию в `/root/asgard-backups/` и добавляет один блок.

```caddyfile
asgardmmo.online {
    reverse_proxy asgard-online-game:3000
}
```

Выполните команду один раз. Она проверит итоговый файл через `caddy validate`. На Praktika с `admin off` и Caddy 2.11.4 утилита сравнивает исходную конфигурацию со снимком `/config/caddy/autosave.json`, посылает работающему Caddy сигнал `SIGUSR1` и ждёт нового снимка с ожидаемыми маршрутами. При включённом стандартном Admin API используется `caddy reload`. Блок следует также сохранить в источнике конфигурации Praktika, если её собственный процесс деплоя перезаписывает этот файл.

```bash
cd "$HOME/AsgardOnline" &&
git pull --ff-only origin main &&
python3 deploy/caddy-site.py add
```

Если утилита сообщает о расхождении файла с активной конфигурацией или о существующем маршруте для домена, потребуется сверить конфигурацию с владельцем Praktika.

```bash
# Повторить проверку действующего сайта в той же SSH-сессии.
curl -sS -o /dev/null -w 'Praktika HTTP %{http_code}\n' "https://$praktika_host/"

# Проверить получение страницы игры по публичному HTTPS после выпуска сертификата.
curl -fsS https://asgardmmo.online/ | grep -o '<title>[^<]*'

# Сверить время старта контейнеров с исходным выводом шага 1.
docker inspect -f '{{.Name}} {{.State.StartedAt}}' praktika-caddy-1 praktika-app-1 praktika-worker-1 praktika-db-1 farmilka-game-1
```

Откройте в браузере оба сайта. При проблемах с сертификатом посмотрите сообщения Caddy для домена игры.

```bash
docker logs --since 10m praktika-caddy-1 2>&1 | grep -F 'asgardmmo.online' | tail -20
```

## Обновления и откат

После изменений игры достаточно обновить и пересобрать её контейнер. Имя сервиса остаётся постоянным. Перед обновлением сделайте согласованную копию SQLite. В неё входят владения, игроки и походы. Следующий блок выполняется от root в SSH-сессии.

```bash
cd "$HOME/AsgardOnline" &&
install -d -m 700 "$HOME/asgard-backups" &&
snapshot="world-$(date -u +%Y%m%dT%H%M%SZ).sqlite" &&
docker compose -f compose.shared.yaml exec -T asgard-online-game node -e "const {DatabaseSync}=require('node:sqlite'); new DatabaseSync('/var/lib/asgard/world.sqlite').prepare('VACUUM INTO ?').run('/tmp/'+process.argv[1])" "$snapshot" &&
docker compose -f compose.shared.yaml cp "asgard-online-game:/tmp/$snapshot" "$HOME/asgard-backups/$snapshot" &&
test -s "$HOME/asgard-backups/$snapshot" &&
docker compose -f compose.shared.yaml exec -T asgard-online-game node -e "require('node:fs').unlinkSync('/tmp/'+process.argv[1])" "$snapshot" &&
ls -lh "$HOME/asgard-backups/$snapshot"
```

Для установки с разделом «Версии» сохраните рядом библиотеку выпусков. Выполните в той же оболочке после создания снимка SQLite.

```bash
if docker compose -f compose.shared.yaml exec -T asgard-online-game test -d /var/lib/asgard/releases; then
  docker compose -f compose.shared.yaml exec -T asgard-online-game tar --exclude='releases/.install-*' -C /var/lib/asgard -czf - releases > "$HOME/asgard-backups/$snapshot.releases.tar.gz"
fi
```

После успешного создания копии получите код из GitHub и пересоберите игровой сервис. Сервер добавляет в существующую SQLite таблицы сезонов. Главная страница открывает меню аккаунта, миров и матчей. Карта обычного мира доступна по `/play?world=classic`, старые партии доступны по `/chronicles` и `/saga`. Для ускоренной тренировки откройте `/?training=1`. Резервную копию сохраните до проверки игры.

```bash
cd "$HOME/AsgardOnline" &&
git switch main &&
git pull --ff-only origin main &&
docker compose -f compose.shared.yaml up -d --build --no-deps --wait asgard-online-game &&
docker compose -f compose.shared.yaml ps asgard-online-game &&
curl -fsS https://asgardmmo.online/ | grep -o '<title>[^<]*'
```

Система раздачи при первом запуске делает установленную версию общей. В дальнейшем пересборка добавляет выпуск в библиотеку. Откройте «Версии» в CRM, назначьте сборку тестовым аккаунтам или выберите «Открыть всем». Проверить назначение можно по `/api/release` в браузере игрока. [Инструкция по раздаче и откату](CRM.md#версии-игры).

Для установки конкретного релиза GitHub после резервного копирования получите его тег командой `git fetch --tags origin` и перейдите на него командой `git switch --detach ИМЯ_ТЕГА`. Выполните команды Compose из блока выше, начиная с `docker compose`. В CRM выберите выпуск по имени и идентификатору из описания релиза. После «Открыть всем» сравните поле `build` публичного ответа с этим идентификатором.

```bash
curl -fsS https://asgardmmo.online/api/release | python3 -m json.tool
```

Ожидаемый заголовок — `Асгард Онлайн — Главное меню`. Аккаунты, оба мира, лобби и приказы хранятся в существующем томе и входят в резервную копию `world.sqlite`. Для привязки прежнего дома игрок регистрируется в том же браузере или указывает свой сохранённый ключ. Для проверки сезонного клиента и открытого рейтинга выполните команды ниже. Запрос рейтинга не занимает игровое место.

```bash
curl -fsS https://asgardmmo.online/ | grep -F 'name="asgard-edition" content="hall"'
curl -fsS https://asgardmmo.online/api/hall | python3 -m json.tool
curl -fsS 'https://asgardmmo.online/play?world=classic' | grep -F 'name="asgard-edition" content="season"'
curl -fsS https://asgardmmo.online/api/season/ranking | python3 -m json.tool
```

Проверить версию торговли можно из каталога репозитория. При совпадении модулей команда выводит сообщение об обновлении. Затем откройте [учебный тракт](https://asgardmmo.online/?training=trade), выберите «Отправить груз» и сравните два маршрута.

```bash
curl -fsS https://asgardmmo.online/commerce.mjs | cmp - public/commerce.mjs && echo 'Торговый модуль обновлён'
```

Чтобы проверить графику карты, сравните рельеф и наборы эмблем первой и последней эпох с файлами из текущего `main`.

```bash
for atlas in land seals-0 seals-8; do
  curl -fsS "https://asgardmmo.online/art/$atlas.webp" | cmp - "public/art/$atlas.webp" || break
  echo "Атлас $atlas обновлён"
done
```

Если после обновления видна прежняя игра, откройте [учебную державу с двумя городами](https://asgardmmo.online/?training=realm). Старые закладки `/?mode=shared` и `/?mode=practice` теперь перенаправляют в главное меню и в учебную высадку. Прежняя кампания доступна по `/chronicles`, первая версия — по `/saga`.

Чтобы найти расхождение, выполните в каталоге репозитория на VPS следующие команды. Они покажут версию в Git, заголовок страницы у игрового сервиса и результат запроса через публичный домен.

```bash
git log -1 --format='%h %s'
docker exec praktika-caddy-1 wget -Y off -qO- http://asgard-online-game:3000/ | grep -o '<title>[^<]*'
curl -fsSL 'https://asgardmmo.online/?mode=practice' | grep -o '<title>[^<]*'
```

Прямой ответ из Docker должен содержать «Главное меню», а ответ учебной высадки — «Северный атлас». Если старый заголовок виден уже внутри Docker, проверьте результат пересборки игрового сервиса. Если внутри Docker версия новая, а домен отдаёт другую, сравните публичный ответ с ответом локального Caddy для того же адреса.

```bash
curl --resolve asgardmmo.online:443:127.0.0.1 -fsSL 'https://asgardmmo.online/?mode=practice' | grep -o '<title>[^<]*'
```

Проверить обновление маршрутов можно в [учебной высадке](https://asgardmmo.online/?training=1). Выберите отряд, проложите маршрут через «Ещё точка» и отправьте его. На карте появятся пронумерованные стрелки с временем до прибытия.

Чтобы проверить бой по раундам после обновления, откройте [бой за поселенца](https://asgardmmo.online/?training=skirmish) и нажмите «Начать учебный бой». Для проверки отступления доступна [позиция охраны](https://asgardmmo.online/?training=withdrawal).

Для проверки обновления осад после пересборки откройте [учебную осаду](https://asgardmmo.online/?training=siege) и нажмите «Осада · Воронья застава». В [учебной обороне](https://asgardmmo.online/?training=defense) та же позиция показана со стороны гарнизона. Обе тренировки используют локальное сохранение браузера.

Если нужно снять игру с домена, команда `remove` удалит только точный блок, который добавила утилита. После успешного применения можно остановить игру. Том с миром сохранится.

```bash
cd "$HOME/AsgardOnline" &&
python3 deploy/caddy-site.py remove &&
docker compose -f compose.shared.yaml stop asgard-online-game
```
