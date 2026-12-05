# Данные Unciv

Названия на русском языке, стоимость, зависимости и описания правил происходят из набора Civ V – Gods & Kings проекта Unciv. Использована ревизия «26e324305685ef7eb742e82354d2bb214c7f151d». Авторы — участники Unciv. При преобразовании удаляются ссылки на оформление и звук. Схематичная карта и интерфейс Асгарда рисуются кодом проекта. [Исходные данные](https://github.com/yairm210/Unciv/tree/26e324305685ef7eb742e82354d2bb214c7f151d/android/assets/jsons) · [Лицензия MPL 2.0](Unciv-MPL-2.0.txt)

Преобразованный файл доступен в читаемом виде по адресу `/unciv-rules.mjs`. Текст лицензии доступен по адресу `/unciv-license.txt`. Для воспроизведения из корня репозитория нужны Git и Python 3.9 или новее.

```bash
git clone https://github.com/yairm210/Unciv.git /tmp/unciv-asgard-reference
git -C /tmp/unciv-asgard-reference checkout --detach 26e324305685ef7eb742e82354d2bb214c7f151d
python3 reference/import-unciv.py /tmp/unciv-asgard-reference
```
