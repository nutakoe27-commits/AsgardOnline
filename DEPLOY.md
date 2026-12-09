# Деплой из GitHub на asgardmmo.online

**На VPS с Ubuntu 26.04 и работающей Praktika используйте [инструкцию для общего Caddy](DEPLOY-SHARED.md).**

Эта инструкция рассчитана на отдельный VPS со свободными портами 80/443, Ubuntu 24.04 LTS, публичным IP и пользователем с доступом по SSH и sudo. Комплект состоит из игры на Node.js 24 и Caddy. Оба сервиса запускаются через Docker Compose. Caddy принимает запросы на домене и автоматически получает и обновляет TLS-сертификат. Мир и сессии хранятся в SQLite в отдельном Docker-томе.

Исходники для VPS берутся из ветки `main` репозитория `nutakoe27-commits/AsgardOnline`. Первый запуск использует `git clone`, последующие обновления — `git pull --ff-only` и пересборку. Эти команды выполняет владелец VPS.

## 1. Настройте DNS и войдите на VPS

1. В панели DNS для `asgardmmo.online` укажите запись `A`, имя `@`, значение — публичный IPv4 вашего VPS. При наличии `AAAA` убедитесь, что она указывает на рабочий IPv6 того же сервера. Если используете Cloudflare, для первого запуска выберите **DNS only**.
   Для CRM добавьте запись `A` с именем `admin` на тот же IPv4. Для перенаправления прежних ссылок сохраните старые записи `attackdefence.online` и `admin.attackdefence.online`.
2. В сетевых правилах провайдера разрешите входящие TCP-порты **80** и **443**. Сохраните правило для вашего SSH-порта. Порт 3000 используется внутри Docker.
3. На своём компьютере замените `USER` и `VPS_IP` значениями из панели хостинга. При первом входе сверьте отпечаток ключа VPS с данными провайдера.

```bash
# Проверить, на какой IPv4 указывает домен.
nslookup -type=A asgardmmo.online 1.1.1.1

# Проверить IPv6. Если на VPS только IPv4, запись AAAA должна отсутствовать.
nslookup -type=AAAA asgardmmo.online 1.1.1.1

# Войти на сервер по SSH. Для другого порта используйте ssh -p ПОРТ USER@VPS_IP.
ssh USER@VPS_IP
```

Дальнейшие команды, кроме явно помеченных, выполняются в этой SSH-сессии.

```bash
# Посмотреть дистрибутив и версию. Команды установки Docker ниже даны для Ubuntu 24.04.
cat /etc/os-release

# Проверить, кто уже использует порты HTTP и HTTPS.
sudo ss -ltnp '( sport = :80 or sport = :443 )'
```

На чистом VPS список слушателей этих портов пуст. Если предыдущая версия игры уже запускалась из ZIP с этим Compose-проектом, перед переходом сделайте копию базы по шагу 5 из старого каталога. Новый запуск подхватит тома проекта `asgard-online`. Если порты заняты действующим прокси другого сайта, этому домену требуется отдельная конфигурация в действующем прокси.

Если в Ubuntu включён UFW, разрешите веб-трафик и в нём.

```bash
sudo ufw status
# Следующие команды нужны при статусе active.
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

## 2. Установите Git и Docker

```bash
# Обновить список пакетов и установить Git, curl и доверенные сертификаты.
sudo apt-get update
sudo apt-get install -y git curl ca-certificates

# Проверить, установлены ли Docker Engine и плагин Compose.
sudo docker version
sudo docker compose version
```

Если Docker работает и доступен современный Compose v2 или новее, переходите к шагу 3. Для чистой Ubuntu 24.04 выполните команды ниже.

```bash
# Создать каталог ключей APT и установить открытый ключ репозитория Docker.
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# Подключить официальный репозиторий для Ubuntu 24.04 (noble) и архитектуры вашего VPS.
arch=$(dpkg --print-architecture)
echo "deb [arch=$arch signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null

# Получить пакеты Docker, сборщик образов и плагин Compose.
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Запустить Docker сейчас и включить его при загрузке VPS.
sudo systemctl enable --now docker
sudo docker compose version
```

[Официальная инструкция Docker для Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

## 3. Скачайте main с GitHub

Выполните **один** из двух вариантов от своего SSH-пользователя. Оба создают рабочий каталог `~/AsgardOnline`. Если вы уже клонировали этот репозиторий в этот каталог, для обновления используйте шаг 6.

**Для публичного репозитория** достаточно HTTPS.

```bash
git clone --branch main --single-branch https://github.com/nutakoe27-commits/AsgardOnline.git "$HOME/AsgardOnline"
```

**Для приватного репозитория** дайте VPS доступ на чтение через deploy key. Команды выполняются на VPS.

```bash
# Подготовить закрытый каталог SSH.
install -d -m 700 "$HOME/.ssh"

# Создать отдельный ключ для чтения репозитория. Готовую пару с этим именем можно использовать повторно.
test -f "$HOME/.ssh/asgard_github" || ssh-keygen -t ed25519 -N '' -C 'AsgardOnline VPS read-only' -f "$HOME/.ssh/asgard_github"

# Вывести публичную часть для добавления в GitHub.
cat "$HOME/.ssh/asgard_github.pub"
```

В GitHub откройте **репозиторий → Settings → Deploy keys → Add deploy key**, вставьте целиком строку из файла `.pub`, задайте название `AsgardOnline VPS` и оставьте **Allow write access** выключенным. Ключ без суффикса `.pub` хранится на VPS. При первом SSH-соединении сверьте показанный отпечаток сервера GitHub с опубликованным для того же алгоритма. [Отпечатки ключей GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints)

```bash
# Клонировать main и закрепить выбор ключа для последующих git pull в этой копии.
git clone --branch main --single-branch \
  --config 'core.sshCommand=ssh -i ~/.ssh/asgard_github -o IdentitiesOnly=yes' \
  git@github.com:nutakoe27-commits/AsgardOnline.git "$HOME/AsgardOnline"
```

## 4. Соберите игру и проверьте HTTPS

```bash
# Перейти в каталог с compose.yaml и проверить ветку и полученный коммит.
cd "$HOME/AsgardOnline"
git status --short --branch
git log -1 --oneline

# Проверить конфигурацию. При успехе команда ничего не печатает.
sudo docker compose config --quiet

# Собрать игру, запустить игру и Caddy в фоне, дождаться готовности.
sudo docker compose up -d --build --wait

# Проверить контейнеры. У game ожидается healthy, у caddy — Up.
sudo docker compose ps
```

Caddy получит сертификат, когда DNS обновится и домен станет доступен извне. **С вашего компьютера** выполните две проверки.

```bash
# Должен вернуться редирект на HTTPS.
curl -I http://asgardmmo.online/

# Должен вернуться HTML игры с заголовком Asgard Online.
curl -fsS https://asgardmmo.online/
```

Откройте сайт. После загрузки игрового API на карте появится столица, а рядом с ней — очередь производства. В личном учебном мире выберите следопытов и подтвердите короткий маршрут. Через пять секунд отряд сделает первый шаг. [Открыть игру](https://asgardmmo.online/)

Если страница не открывается, на VPS посмотрите состояние сервисов и сообщения Caddy о выпуске сертификата.

```bash
cd "$HOME/AsgardOnline"
sudo docker compose ps
sudo docker compose logs --tail=80 caddy game
```

## 5. Сделайте резервную копию мира

Выполняйте из каталога с работающим `compose.yaml`. Для первого перехода с ZIP это каталог прежнего выпуска. SQLite сохранит согласованную копию игры и сессий. Ещё одну копию стоит хранить вне VPS.

```bash
# Подготовить каталог с доступом только для владельца и имя снимка.
install -d -m 700 "$HOME/asgard-backups"
snapshot="world-$(date -u +%Y%m%dT%H%M%SZ).sqlite"

# Создать снимок внутри контейнера, скопировать на VPS и убрать временную копию при успехе.
sudo docker compose exec -T game node -e "const {DatabaseSync}=require('node:sqlite'); new DatabaseSync('/var/lib/asgard/world.sqlite').prepare('VACUUM INTO ?').run('/tmp/'+process.argv[1])" "$snapshot" &&
sudo docker compose cp "game:/tmp/$snapshot" "$HOME/asgard-backups/$snapshot" &&
sudo docker compose exec -T game node -e "require('node:fs').unlinkSync('/tmp/'+process.argv[1])" "$snapshot"
```

Для установки с версионированием также сохраните библиотеку из того же тома после снимка SQLite.

```bash
if sudo docker compose exec -T game test -d /var/lib/asgard/releases; then
  sudo docker compose exec -T game tar --exclude='releases/.install-*' -C /var/lib/asgard -czf - releases > "$HOME/asgard-backups/$snapshot.releases.tar.gz"
fi
```

## 6. Обновите игру после нового коммита в main

Подключитесь по SSH, перейдите в каталог игры и сделайте снимок по шагу 5. Далее выполните блок целиком. При ошибке цепочка остановится.

```bash
# Получить новые коммиты без создания merge-коммита на VPS.
cd "$HOME/AsgardOnline" &&
git switch main &&
git pull --ff-only origin main &&

# Проверить Compose, пересобрать изменившийся код и дождаться готовности игры.
sudo docker compose config --quiet &&
sudo docker compose up -d --build --wait &&

# Переподключить актуальный Caddyfile после обновления из Git.
sudo docker compose up -d --no-deps --force-recreate --wait caddy &&

# Показать установленный коммит и состояние сервисов.
git log -1 --oneline &&
sudo docker compose ps
```

После первой установки системы версий новые сборки появляются в библиотеке CRM. Выберите аудиторию в разделе «Версии». [Правила раздачи и отката](CRM.md#версии-игры).

Повторите внешнюю проверку HTTPS из шага 4. Публикация коммита и обновление VPS — две отдельные операции. Команды выше используют прежние тома мира и сертификатов. Опция `-v` у `docker compose down` удаляет тома. Для обычной остановки используйте `sudo docker compose stop`, для запуска — `sudo docker compose start`.

### Восстановление из копии

Восстановление заменяет состояние мира и сессий содержимым выбранного снимка. Сначала сделайте отдельную копию текущего состояния по шагу 5. Укажите путь к нужному снимку и выполните из каталога выпуска. Вспомогательный контейнер проверяет целостность входной базы и копирует её через API SQLite. Игра запустится после успешного восстановления.

```bash
snapshot_path="$HOME/asgard-backups/ИМЯ_КОПИИ.sqlite"
sudo test -s "$snapshot_path" &&
sudo docker compose stop game &&
if sudo test -f "$snapshot_path.releases.tar.gz"; then
  sudo cat "$snapshot_path.releases.tar.gz" | sudo docker compose run --rm -T --no-deps game tar -C /var/lib/asgard -xzf -
fi &&
sudo cat "$snapshot_path" | sudo docker compose run --rm -T --no-deps game node -e "
  const fs = require('node:fs');
  const {DatabaseSync, backup} = require('node:sqlite');
  fs.writeFileSync('/tmp/restore.sqlite', fs.readFileSync(0));
  const source = new DatabaseSync('/tmp/restore.sqlite', {readOnly:true});
  if (source.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Повреждённая копия');
  if (!source.prepare('SELECT state FROM world WHERE id=1').get()) throw Error('В копии отсутствует мир');
  if (source.prepare(\"SELECT 1 FROM sqlite_schema WHERE name='release_builds'\").get())
    for (const {id} of source.prepare('SELECT id FROM release_builds').all())
      if (!fs.existsSync('/var/lib/asgard/releases/'+id+'/league-engine.mjs')) throw Error('Восстановите архив releases для этого снимка');
  backup(source, '/var/lib/asgard/world.sqlite').catch(e => { console.error(e.message); process.exitCode=1; });
" &&
sudo docker compose up -d --wait
```
