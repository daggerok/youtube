# YouTube Channel Content Dashboard

Every video of a YouTube channel in one table, with a watch status and a note of your own for each, kept in your browser and in your Google Sheet, so another device shows the same. For anyone who works through a channel video by video. No server: the page talks to YouTube and Google from your browser. The interface is in English. Live at https://daggerok.github.io/youtube/

<a id="toc"></a>

- [Contents](#english)
  - [How to use](#how-to-use)
  - [Features](#features)
  - [Troubleshooting](#troubleshooting)
  - [Getting started](#getting-started)
  - [License](#license)
- [Оглавление](#russian)
  - [Как пользоваться](#kak-polzovatsya)
  - [Возможности](#vozmozhnosti)
  - [Если что-то не работает](#ne-rabotaet)
  - [Запуск для разработки](#zapusk)
  - [Лицензия](#licenziya)

---

<a id="english"></a>

<a id="how-to-use"></a>
## How to use

1. Open https://daggerok.github.io/youtube/ - the settings are open until a YouTube key is saved, later ⚙️ opens them
2. Get a YouTube key: at https://console.cloud.google.com/ create or pick a project, enable YouTube Data API v3, create an API key and paste it into `YouTube Data API v3 Key`
3. Type a channel link or its @handle in the field on top and press ⬇: the videos of the channel fill the table
4. Click the status of a video to move it from Unwatched to Watching, then Watched, then back
5. Double-click the name of a video to write a note, Enter saves it
6. Optional, to keep the statuses and notes in a Google Sheet and see them on another device:
   - In the same Google Cloud project enable the Google Sheets API, set up the OAuth consent screen with your email under Test users, and create an OAuth client ID of type Web application with the authorized origin `https://daggerok.github.io`
   - Paste it into `Google OAuth Client ID` and press Connect Google
   - Press Create new Spreadsheet, or paste the link of your own and press Attach / Ensure Tabs
7. On another device open the page, paste the same client ID and spreadsheet link and connect Google

[back to contents](#toc)

<a id="features"></a>
## Features

**Channel and loading**
- A channel by its link or @handle, in any alphabet; Enter shows what the sheet or this browser already has, and reads YouTube when there is nothing yet
- The last channel opens by itself with the page, and with a YouTube key its new videos are added
- ⬇ adds only the new videos
- 🔄 Full Refresh rebuilds the list from all videos of the channel; statuses, notes and rows you added to the sheet by hand stay, those rows after the channel list
- Without a YouTube key a channel that is already in your sheet still opens
- The type of a video, Live, Shorts or Video, comes from the words of its title

**Table**
- Columns Datetime, Type, Name, URL, Status and Note; a click on a name sorts, a second click turns the order around
- A filter box under every column name, filters of several columns must all match, the sort and the filters are remembered
- The counter above the table shows how many videos pass the filters and how many there are in all
- The slider next to it makes the text of the table smaller or bigger
- On a window narrower than 1440 px the table becomes cards with filters by name and status
- Only https links to YouTube open, any other address is shown as plain text

**Column filters**
- Letter case does not matter, spaces count as they are typed, no quotes are needed
- `2022*Mentorship` or `2022&Mentorship` finds 2022 and later in the text Mentorship, with anything between them
- `2022|Mentorship` finds either of the two
- `2022*Mentorship&Live|2016*Mentorship` mixes them: `*` and `&` are applied before `|`
- `*`, `&` and `|` cannot be searched for themselves, there are no brackets

**Statuses and notes**
- A status per video: ⚪️ Unwatched, 🟡 Watching, 🟢 Watched
- A note is edited in place: a double-click on the name or the note, or ✏️; a double-click on the note puts the caret where you clicked, and the page does not scroll
- Enter or a click elsewhere saves the note, Shift+Enter adds a line, Esc cancels

**Google Sheets**
- One spreadsheet for all channels, a tab `YT-<handle>` for each, with the columns datetime, type, name, url, status, note, created and updated
- Each status or note goes to the sheet at once, only its own cells are written
- An edit made without Google, or one the sheet did not take, waits in this browser and goes to the sheet at the next load from it; when the same video was changed in both places, the later change wins
- A row deleted from the sheet disappears here too; a video of the channel comes back as Unwatched when ⬇ or 🔄 meets it on YouTube again
- The Google sign-in lives in memory only and renews itself; 🔌 disconnects, and it stays disconnected until you connect again
- ↻ creates the tab when it is missing and loads the list from the sheet again

**Toolbar and settings**
- Two dots on the console button: a YouTube key is set, Google Sheets is connected; the button opens the Debug Console with what the page did
- Export saves the rows that pass the filters as a CSV file, in the order of the sort
- Theme button: light, dark or Auto (an A on the icon), which follows your system at once; print is always light
- The key, the client ID, the spreadsheet and your email are hidden behind dots, 👁️ shows and 📋 copies them
- Buttons that make no sense right now are dimmed, not hidden

[back to contents](#toc)

<a id="troubleshooting"></a>
## Troubleshooting

- "Google API Key (YouTube Data) is required": ⬇ and 🔄 read YouTube, paste a YouTube key in ⚙️
- "Channel ... is not opened: a YouTube API key is needed": this browser and your sheet do not know the channel yet, paste a YouTube key and try again
- Connect Google is dimmed: paste the Google OAuth Client ID in ⚙️ first
- "This browser's storage is full or blocked": the change lives only until the page is reloaded or closed, connect Google Sheets before that and it is saved there

[back to contents](#toc)

<a id="getting-started"></a>
## Getting started

```bash
git clone git@github.com:daggerok/youtube.git
cd youtube
python3 -m http.server 8080   # then open http://localhost:8080
bun test tests                # or: node --test tests/*.test.js
```

- Stack: one `index.html` with React 18, Babel in the browser and Tailwind 3 from `lib/`, no build and no dependencies to install
- To connect Google locally add the local address to the authorized origins of the OAuth client
- The keys are never in the repo: the page keeps them in this browser, and a local `google.json` for your own notes is ignored by git
- Tests read the scripts out of `index.html`, a pull request runs them in GitHub Actions
- Deploy: GitHub Pages serves `index.html` of `main` as it is

[back to contents](#toc)

<a id="license"></a>
## License

MIT, see [LICENSE](LICENSE)

[back to contents](#toc)

---

<a id="russian"></a>

Все видео YouTube-канала в одной таблице, у каждого свой статус просмотра и своя заметка; они хранятся в твоём браузере и в твоей Google Sheet, поэтому на другом устройстве видно то же самое. Для тех, кто проходит канал видео за видео. Без сервера: страница обращается к YouTube и Google прямо из браузера. Интерфейс на английском. Работает на https://daggerok.github.io/youtube/

<a id="kak-polzovatsya"></a>
## Как пользоваться

1. Открой https://daggerok.github.io/youtube/ - настройки открыты, пока не сохранён ключ YouTube, потом их открывает ⚙️
2. Получи ключ YouTube: на https://console.cloud.google.com/ создай или выбери проект, включи YouTube Data API v3, создай API key и вставь его в `YouTube Data API v3 Key`
3. Впиши в поле наверху ссылку на канал или его @handle и нажми ⬇: видео канала появятся в таблице
4. Кликай по статусу видео: Unwatched, затем Watching, затем Watched и снова сначала
5. Дважды кликни по названию видео, чтобы написать заметку, Enter сохраняет её
6. Необязательно, чтобы хранить статусы и заметки в Google Sheet и видеть их на другом устройстве:
   - В том же проекте Google Cloud включи Google Sheets API, настрой экран согласия OAuth со своим email в Test users и создай OAuth client ID типа Web application с разрешённым origin `https://daggerok.github.io`
   - Вставь его в `Google OAuth Client ID` и нажми Connect Google
   - Нажми Create new Spreadsheet или вставь ссылку на свою таблицу и нажми Attach / Ensure Tabs
7. На другом устройстве открой страницу, вставь тот же client ID и ссылку на таблицу и подключи Google

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Канал и загрузка**
- Канал по ссылке или @handle, на любом алфавите; Enter показывает то, что уже есть в таблице или в этом браузере, а если ничего нет, читает YouTube
- Последний канал открывается сам вместе со страницей, и с ключом YouTube к нему добавляются новые видео
- ⬇ добавляет только новые видео
- 🔄 Full Refresh собирает список заново из всех видео канала; статусы, заметки и строки, добавленные в таблицу вручную, остаются, эти строки стоят после списка канала
- Без ключа YouTube канал, который уже есть в твоей таблице, всё равно открывается
- Тип видео, Live, Shorts или Video, определяется по словам в названии

**Таблица**
- Столбцы Datetime, Type, Name, URL, Status и Note; клик по названию сортирует, второй клик меняет порядок
- Поле фильтра под названием каждого столбца, фильтры нескольких столбцов должны совпасть все, сортировка и фильтры запоминаются
- Счётчик над таблицей показывает, сколько видео прошло фильтры и сколько их всего
- Ползунок рядом делает текст таблицы мельче или крупнее
- В окне уже 1440 px вместо таблицы карточки с фильтрами по названию и статусу
- Открываются только https-ссылки на YouTube, любой другой адрес показан простым текстом

**Фильтры столбцов**
- Регистр букв не важен, пробелы учитываются как набраны, кавычки не нужны
- `2022*Mentorship` или `2022&Mentorship` находит 2022 и дальше в тексте Mentorship, между ними может быть что угодно
- `2022|Mentorship` находит любое из двух
- `2022*Mentorship&Live|2016*Mentorship` сочетает их: `*` и `&` применяются раньше, чем `|`
- Сами знаки `*`, `&` и `|` найти нельзя, скобок нет

**Статусы и заметки**
- Статус у каждого видео: ⚪️ Unwatched, 🟡 Watching, 🟢 Watched
- Заметка правится на месте: двойной клик по названию или заметке либо ✏️; двойной клик по заметке ставит курсор туда, куда ты кликнул, и страница не прокручивается
- Enter или клик в другом месте сохраняет заметку, Shift+Enter добавляет строку, Esc отменяет

**Google Sheets**
- Одна таблица Google на все каналы, для каждого вкладка `YT-<handle>` со столбцами datetime, type, name, url, status, note, created и updated
- Каждый статус и каждая заметка сразу уходят в таблицу, записываются только их ячейки
- Правка без Google или та, которую таблица не приняла, ждёт в этом браузере и уходит в таблицу при следующей загрузке из неё; если одно видео изменено в обоих местах, побеждает более позднее изменение
- Строка, удалённая из таблицы, пропадает и здесь; видео канала вернётся как Unwatched, когда ⬇ или 🔄 снова встретит его на YouTube
- Вход в Google хранится только в памяти и продлевается сам; 🔌 отключает, и он остаётся отключённым, пока ты не подключишься снова
- ↻ создаёт вкладку, если её нет, и заново загружает список из таблицы

**Панель и настройки**
- Две точки на кнопке консоли: задан ключ YouTube, подключены Google Sheets; кнопка открывает Debug Console с тем, что сделала страница
- Export сохраняет строки, прошедшие фильтры, в CSV в порядке сортировки
- Кнопка темы: светлая, тёмная или Auto (буква A на значке), которая сразу следует за системой; печать всегда светлая
- Ключ, client ID, таблица и твой email скрыты точками, 👁️ показывает, 📋 копирует
- Кнопки, которые сейчас не имеют смысла, приглушены, а не спрятаны

[к оглавлению](#toc)

<a id="ne-rabotaet"></a>
## Если что-то не работает

- "Google API Key (YouTube Data) is required": ⬇ и 🔄 читают YouTube, вставь ключ YouTube в ⚙️
- "Channel ... is not opened: a YouTube API key is needed": этот браузер и твоя таблица ещё не знают канал, вставь ключ YouTube и попробуй снова
- Connect Google приглушена: сначала вставь Google OAuth Client ID в ⚙️
- "This browser's storage is full or blocked": изменение живёт только до перезагрузки или закрытия страницы, подключи до этого Google Sheets, и оно сохранится там

[к оглавлению](#toc)

<a id="zapusk"></a>
## Запуск для разработки

```bash
git clone git@github.com:daggerok/youtube.git
cd youtube
python3 -m http.server 8080   # затем открой http://localhost:8080
bun test tests                # или: node --test tests/*.test.js
```

- Стек: один `index.html` с React 18, Babel в браузере и Tailwind 3 из `lib/`, без сборки и без установки зависимостей
- Чтобы подключить Google локально, добавь локальный адрес в разрешённые origins OAuth-клиента
- Ключей в репозитории нет: страница хранит их в этом браузере, а локальный `google.json` для своих записей git не видит
- Тесты берут скрипты прямо из `index.html`, pull request запускает их в GitHub Actions
- Публикация: GitHub Pages отдаёт `index.html` из `main` как есть

[к оглавлению](#toc)

<a id="licenziya"></a>
## Лицензия

MIT, см. [LICENSE](LICENSE)

[к оглавлению](#toc)
