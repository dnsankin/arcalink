# ArcaLink Sync

Синхронизация заметок через ArcaLink. Sync Obsidian notes across devices through ArcaLink, with shared folders, optional encryption and Telegram import.

[Русский](#русский) · [English](#english)

## Русский

ArcaLink Sync синхронизирует заметки Obsidian между устройствами через сервис ArcaLink. Плагин поддерживает личные хранилища, общие папки, совместное редактирование, шифрование личных заметок и получение сообщений и вложений из Telegram.

[Android-помощник](https://arcalink.ru/android) добавляет виджеты заметок и списка дел, быстрые записи, фото и голос. В разделе «Мобильный помощник» можно получить APK с любого устройства в общий обменник; он появится на устройствах, синхронизирующих эту папку. Установка на Android выполняется вручную. В версии 1.0.30 совместимый Компаньон может самостоятельно передавать обычные файлы после подтверждения подключения в обоих приложениях. Общие папки и совместные заметки продолжает обслуживать плагин; для Free нужно доступное второе устройство.

### История версий

**1.0.61** от 10.12.2026 — В настройках появился подробный расчёт занятого места. Удалённые файлы исключаются из квоты, когда клиент владельца подтвердит, какие фрагменты больше не нужны. Сервер хранит их не менее 30 дней с момента подтверждения. Перед отправкой файла клиент проверяет доступность фрагментов в облаке и повторно загружает недостающие из локальной базы.

**1.0.60** от 10.12.2026 — При автоматической синхронизации на мобильных устройствах изменения открытой Markdown-заметки до 256 КиБ могут уйти в облако раньше крупных вложений. Приоритет действует в личном хранилище без шифрования, если серверная версия есть в истории заметки. Мобильный клиент отправляет до четырёх записей в одном пакете.

**1.0.59** от 10.12.2026 — В контекстном меню файла и редактора можно опубликовать заметку, обновить страницу по прежней ссылке или снять её с публикации после подтверждения. В настройках остались список страниц и копирование ссылок.

**1.0.58** от 03.12.2026 (сборка для ручной установки) — Совместимый Компаньон получает заметки, задачи, файлы обмена и разрешённые вложения по Free/P2P без запуска Obsidian на телефоне. Для чтения нужен доступный получатель и разрешение в настройках Компаньона.

**1.0.56** от 02.12.2026 — Исправлена проверка вложений от 512 МиБ при публикации заметки. Предпросмотр теперь принимает ссылку на синхронизированную модель SKP такого размера.

**1.0.55** от 30.11.2026 — Лимит личной синхронизации по умолчанию увеличен до 2 ГиБ на файл. При обновлении прежние значения 50 и 300 МиБ заменяются на 2 048 МиБ. Для облака ArcaLink перед обработкой файла больше 300 МиБ плагин проверяет свободное место. При нехватке места или недоступности проверки файл остаётся на устройстве.

**1.0.54** от 26.11.2026 — опубликовано восстановление первоначальной синхронизации общих папок. Можно сохранить копии конфликтующих версий и выбрать нужную в карточке папки. Подтверждённые изменения переживают перезапуск. Сборка для каталога воспроизводится из публичных исходников.

**1.0.53** (предрелизная сборка) от 26.11.2026 — если первоначальная синхронизация общей папки остановилась на конфликте, в настройках видны путь и версии файла. Владелец или редактор может сохранить копию и выбрать версию. Проверка продолжится и после решения на другом устройстве. Совпадающие локальные изменения подтверждаются без повторной отправки, а опрос неизменной очереди больше не переписывает её снимок.

**1.0.52** от 25.11.2026 — при повторном открытии хранилища на Mac локальные резервные копии пропускают уже проверенные неизменившиеся файлы. Первый запуск после обновления выполняет полный обход. Индикатор проверяет конфликты при смене заметки и состояния ошибок, а журнал обрабатывает новые сообщения пакетами. Это снижает фоновую нагрузку при открытой заметке.

**1.0.51** от 20.11.2026 — если при удалении файла из общей папки в локальной базе отсутствует запись, ArcaLink сверяет удаление с сервером. Подтверждённое удаление освобождает очередь. При обрыве связи проверка возобновится, а сохранившуюся серверную версию можно проверить в разделе «Общие папки».

**1.0.50** от 19.11.2026 — в строке состояния рабочего стола остаётся цветная точка. Этап синхронизации, очереди и сообщения видны в шапке настроек ArcaLink. При запуске локальные резервные копии обрабатывают существующие файлы один раз, а фоновый снимок больше не перечитывает весь каталог блоков для каждой заметки.

**1.0.49** от 19.11.2026 — галка «Публиковать вложения», скачивание ZIP и произвольных типов файлов, потоковая загрузка в пределах общей квоты аккаунта. Исправлены завершение восстановления общей папки и голубой индикатор при пустой очереди. Конфликт отдельного файла отображается предупреждением при работающем подключении.

**1.0.48** от 19.11.2026 — если системная корзина Windows недоступна, синхронизированные удаления используют локальную корзину хранилища. Проверяется фактическое удаление файла. При запуске повторяется обработка сохранённых удалений. Общие папки с сохранённым журналом продолжают штатную сверку. Заблокированная общая папка отображает ошибку индикатора.

**1.0.47** от 16.11.2026 — в общих папках можно сравнить и разрешить конфликты. Карточка успешной публикации папки исчезает после завершения. Уточнены статусы синхронизации и повторное подключение после обрывов.

**1.0.46** от 15.11.2026 — сверка Shared2 пропускает файлы Finder и возобновляется для ранее подключённых папок. При обновлении облачной привязки ArcaLink повторяет запросы после HTTP 429 и обрабатывает ответы без JSON.

**1.0.45** от 14.11.2026 — настольный ArcaLink автоматически восстанавливает LiveSync после возвращения сети.

**1.0.44** от 13.11.2026 — Android получил индикатор проверки локальной базы и возобновление сверки с сохранённой позиции. Фоновый режим включается по согласию пользователя и работает, пока Obsidian запущен. На Vivo проверена передача Shared2 в обе стороны при свёрнутом Obsidian на тестовом сервере.

**1.0.43** от 13.11.2026 — [скачать ZIP](https://arcalink.ru/downloads/arcalink/community/1.0.43/arcalink-sync.zip). Подключение общей папки можно зарегистрировать для устройств одного хранилища. Занятый путь требует выбора; локальные файлы сохраняются. Для включения подключения необходимо обновить устройства аккаунта, которые используют эту папку. Если та же папка уже подключена на устройстве к другому хранилищу, новое подключение ожидает решения. Во время подключения показываются обработанные декодированные байты ответов за сеанс, подтверждённые применения файлов, средняя скорость обработки и время последнего продвижения. Отмена дожидается завершения чтения ответа перед повторной попыткой.

Локальный кандидат **1.0.42** от 12.11.2026 — не опубликован. Компаньон готовится к первому публичному выпуску: отправка файлов, изменение чекбоксов и обновление кэша работают как самостоятельные операции. Плагин продолжает синхронизацию после остановки Компаньона. Для первого подключения войдите в аккаунт в Компаньоне и откройте хранилище в Obsidian. Размер main.js уменьшен до 4 240 439 байт; все девять языков сохранены. Экспериментальный код миграции, его инструменты и тесты удалены; независимые действия сохранены. Совместимость с прежними тестовыми версиями Компаньона и перенос их состояния не входят в требования первой версии. Результаты проверок и ограничения записаны в отчёте приёмки.

Текущий GitHub Release: **[1.0.41](https://github.com/dnsankin/arcalink/releases/tag/1.0.41)**. После обновления перезапустите Obsidian. Для нового формата вложений общих папок обновите все устройства. Очень большие одиночные файлы зависят от памяти устройства.

Версия 1.0.12 отозвана из-за ошибки запуска. Если она установлена, обновитесь до 1.0.14; настройки подключения сохраняются.

| Версия | Дата | Изменения |
| --- | --- | --- |
| [1.0.41](https://github.com/dnsankin/arcalink/releases/tag/1.0.41) | 10.11.2026 | После прерывания сверка общей папки на устройстве владельца пропускает повторное чтение версий, если файл на диске совпадает с подтверждённой версией. |
| [1.0.40](https://github.com/dnsankin/arcalink/releases/tag/1.0.40) | 09.11.2026 | На другом устройстве владельца общая папка подключается по исходному пути. Если по этому пути уже есть файлы, подключение останавливается и сохраняет локальные версии. |
| [1.0.39](https://github.com/dnsankin/arcalink/releases/tag/1.0.39) | 09.11.2026 | На новом устройстве зелёная галочка общей папки открывает выбор пустой локальной папки прямо из «Исключённых папок». После подключения галочка управляет синхронизацией на этом устройстве. |
| [1.0.38](https://github.com/dnsankin/arcalink/releases/tag/1.0.38) | 09.11.2026 | При подключении общей папки к пустой папке участника LiveSync начинает загрузку сразу и продолжает её после прерывания. Индикатор показывает обмен общей папки отдельно от ожидания второго устройства в Free. |
| [1.0.37](https://github.com/dnsankin/arcalink/releases/tag/1.0.37) | 09.11.2026 | После принятия приглашения окно подключения общей папки закрывается сразу после сохранения. Файлы синхронизируются в фоне. В исключениях общие папки помечены отдельно. Зелёная галочка ставит синхронизацию на паузу на этом устройстве, красная показывает наличие отдельной базы. |
| [1.0.36](https://github.com/dnsankin/arcalink/releases/tag/1.0.36) | 09.11.2026 | Общие папки используют штатную сверку LiveSync с отдельным состоянием для каждой базы. При повторном запуске проверенные файлы не перечитываются, а совпадающие входящие файлы не перезаписываются. Индикатор показывает остаток входящей и исходящей очередей. |
| [1.0.35](https://github.com/dnsankin/arcalink/releases/tag/1.0.35) | 05.11.2026 | Исправлена ошибка PouchDB, из-за которой обработка скачанных изменений общей папки могла зависнуть. |
| [1.0.34](https://github.com/dnsankin/arcalink/releases/tag/1.0.34) | 05.11.2026 | Включён новый механизм общих папок. Содержимое переносится в фоне с отображением прогресса, пока Obsidian открыт; после копирования отдельно обозначена проверка данных. При недоступности сервиса создание общей папки сообщает об ошибке подключения. Резервная копия перед записью имеет приоритет перед фоновыми снимками. Исправлена сверка длинных цепочек ревизий при подготовке локальной базы. |
| [1.0.33](https://github.com/dnsankin/arcalink/releases/tag/1.0.33) | 04.11.2026 | Резервирование сохраняет промежуточные версии при одновременной записи файлов. Очистка удаляет вытесненные блоки копий, а сравнение крупных файлов ограничивает чтение текста. |
| [1.0.32](https://github.com/dnsankin/arcalink/releases/tag/1.0.32) | 03.11.2026 | Локальные резервные копии и история версий. Сохранённая и текущая версии текста показаны рядом и прокручиваются вместе. |
| [1.0.31](https://github.com/dnsankin/arcalink/releases/tag/1.0.31) | 02.11.2026 | Исправлена проверка конфликтов крупных вложений: одинаковые версии больше не остаются недоступными из-за формата буфера. При отмене подключения Компаньона синхронизация плагина возобновляется без его перезагрузки. Уменьшен размер main.js ниже 5 МБ. |
| [1.0.30](https://github.com/dnsankin/arcalink/releases/tag/1.0.30) | 01.11.2026 | Подключение самостоятельной синхронизации Компаньона с проверкой кода и передачей управления обычными файлами; общие папки остаются у плагина. Постоянная справка «Как пользоваться». Поддержка нового серверного режима общих папок: фоновые переносы, приглашения по email, отдельное шифрование и подтверждение ключей, сверка прежних копий, прекращение общего доступа и восстановление серверной копии. Режим включается сервисом отдельно; существующие папки переносятся вручную. |
| [1.0.29](https://github.com/dnsankin/arcalink/releases/tag/1.0.29) | 28.10.2026 | Получение Android-помощника с любого устройства в общий обменник без выбора телефона. Короткое описание и исправленная ссылка на сайт загрузки. Удаление каталога общей папки передаётся участникам; устранено восстановление удалённых файлов запоздавшей загрузкой. |
| [1.0.28](https://github.com/dnsankin/arcalink/releases/tag/1.0.28) | 28.10.2026 | Исправлено переполнение памяти при восстановлении крупных вложений на компьютерах; добавлен голубой индикатор передачи. Локальные копии исключённых папок можно перемещать в корзину из единой карточки. Дерево выбора папок открывается свёрнутым. |
| [1.0.27](https://github.com/dnsankin/arcalink/releases/tag/1.0.27) | 27.10.2026 | Исправлено переполнение памяти при восстановлении крупных вложений на Android: блоки декодируются последовательно без накопления всего файла в base64. Добавлена команда «Досинхронизировать файлы» для добавления пропущенных файлов общей папки; существующие общие файлы сохраняются. |
| [1.0.26](https://github.com/dnsankin/arcalink/releases/tag/1.0.26) | 27.10.2026 | Общие папки: сняты пилотные ограничения 100 файлов, 1 МБ на файл и 4 МБ на папку; действует общая квота владельца. Вложения передаются частями с проверкой целостности и продолжением после обрыва. Крупные изменения структуры папки также передаются частями. |
| [1.0.25](https://github.com/dnsankin/arcalink/releases/tag/1.0.25) | 26.10.2026 | Кнопка «Прекратить общий доступ» возвращает папку в обычную синхронизацию хранилища, сохраняя файлы и отзывая доступ участников. Для подтверждения действий с доступом достаточно кнопки «Подтверждаю». |
| [1.0.24](https://github.com/dnsankin/arcalink/releases/tag/1.0.24) | 26.10.2026 | Общие папки доступны на всех действующих платных тарифах, включая Begin. Исправлены серверная проверка тарифа и доступность кнопок в плагине; лимит участников сохранён. |
| [1.0.23](https://github.com/dnsankin/arcalink/releases/tag/1.0.23) | 26.10.2026 | Общие папки: единая карточка с владельцем, правами и приглашениями; выбор папки из дерева; выход участника с сохранением локальных файлов. |
| [1.0.22](https://github.com/dnsankin/arcalink/releases/tag/1.0.22) | 26.10.2026 | Рекомендации диагностики, включая размер чанка, больше не открываются автоматически. Обязательные проверки и ручная диагностика сохранены; параметры синхронизации не меняются. |
| [1.0.21](https://github.com/dnsankin/arcalink/releases/tag/1.0.21) | 26.10.2026 | Управление общими папками в настройках: участники и права, смена роли, отзыв доступа участника и приглашений. Блок совместных заметок убран со страницы настроек. |
| [1.0.20](https://github.com/dnsankin/arcalink/releases/tag/1.0.20) | 25.10.2026 | Значок публикаций светится зелёным, если есть активная страница. Подсветка снимается после отзыва последней публикации. |
| [1.0.19](https://github.com/dnsankin/arcalink/releases/tag/1.0.19) | 25.10.2026 | Кнопка «Обновить публикацию» у каждой страницы в настройках и списке публикаций. Открывает исходную заметку для предпросмотра и сохраняет прежнюю ссылку. |
| [1.0.18](https://github.com/dnsankin/arcalink/releases/tag/1.0.18) | 25.10.2026 | После публикации длинная форма заменяется подтверждением со ссылкой, копированием и кнопкой закрытия. Во время сохранения виден статус «Публикуется…». |
| [1.0.17](https://github.com/dnsankin/arcalink/releases/tag/1.0.17) | 25.10.2026 | Убран предел 100 вложений при публикации заметки. Проверка размера по квоте хранилища сохранена. |
| [1.0.16](https://github.com/dnsankin/arcalink/releases/tag/1.0.16) | 24.10.2026 | Раздел «Публикации» в настройках со сводкой страниц и отзывом. Вложения копируются частями; вместо предела 32 МиБ действует квота хранилища. Уникальные публичные копии и незавершённые загрузки учитываются в общей квоте. Крупные вложения по ссылке отдаются без постоянной копии. |
| [1.0.15](https://github.com/dnsankin/arcalink/releases/tag/1.0.15) | 24.10.2026 | Публикация выбранной заметки как общедоступной страницы с предпросмотром, ручным обновлением и отзывом. Фото увеличиваются и скачиваются, видео воспроизводится. Для незашифрованных вложений — выбор исходников или отдельной копии; для зашифрованных — открытая копия. Публичные оригиналы дедуплицируются. |
| [1.0.14](https://github.com/dnsankin/arcalink/releases/tag/1.0.14) | 19.10.2026 | На смартфоне над заметкой появился статус подключения и синхронизации. Нажатие открывает подробности и настройки. Для Free отдельно показано ожидание второго устройства. Поддерживаются русский и английский; механизм синхронизации не менялся. |
| [1.0.13](https://github.com/dnsankin/arcalink/releases/tag/1.0.13) | 19.10.2026 | Восстановлены запуск и доступ к настройкам у существующих хранилищ. Выбор папок представлен деревом с поиском: зелёная галочка включает обмен на устройстве, красная — облачную копию и обмен на всех устройствах. Снятие галочки исключает папку; облачное изменение требует подтверждения. Сохранённые настройки и независимые локальные исключения сохраняются. |
| [1.0.12](https://github.com/dnsankin/arcalink/releases/tag/1.0.12) | 18.10.2026 | В настройках синхронизации добавлен выбор папок: исключить только на этом устройстве или исключить на всех устройствах и удалить облачную копию. Перед удалением показан расчёт и запрашивается подтверждение; локальные файлы сохраняются. Общее правило действует на Free и платных тарифах, сохраняется при смене тарифа и может быть отменено. |
| [1.0.11](https://github.com/dnsankin/arcalink/releases/tag/1.0.11) | 16.10.2026 | На вкладке «Синхронизация» добавлены пояснения о фоновой работе Android и текущем пределе размера одного файла на устройстве. Уточнены отличие от квоты хранилища и отдельные ограничения общих папок/Telegram. Поддерживаются русский и английский; механизм синхронизации и настройки не меняются. |
| [1.0.10](https://github.com/dnsankin/arcalink/releases/tag/1.0.10) | 14.10.2026 | Исправлена ложная отмена синхронизации с сообщением «сбой модуля» при одновременных запусках. Параллельные запуски ждут общую проверку подключения; настоящие ошибки продолжают блокировать запуск. Старые ответы после смены подключения или выгрузки плагина игнорируются. |
| [1.0.9](https://github.com/dnsankin/arcalink/releases/tag/1.0.9) | 14.10.2026 | Облачные файлы, недогруженные после обрыва сети, остаются в очереди и повторно загружаются с увеличением интервала. Очередь сохраняется при перезапуске. Перед повтором проверяется актуальная ревизия; новая версия или удаление отменяют старую попытку. |
| [1.0.8](https://github.com/dnsankin/arcalink/releases/tag/1.0.8) | 14.10.2026 | Восстановлена кнопка папки обменника в строке состояния. Отсутствующая папка создаётся при открытии, включая вложенные папки. Добавлен пункт «Выйти из приложения» в меню трея. |
| [1.0.7](https://github.com/dnsankin/arcalink/releases/tag/1.0.7) | 13.10.2026 | Белый значок трея на macOS. Восстановлен пункт «Открыть папку обменника»: используется ранее сохранённый путь, добавлены понятные сообщения об открытии и отсутствии папки. |
| [1.0.6](https://github.com/dnsankin/arcalink/releases/tag/1.0.6) | 13.10.2026 | Стартовые уведомления о сбоях связи на мобильном ждут 15 секунд; восстановившиеся ошибки не показываются. Исправлено закрытие окна в трей на Windows, добавлено управление значком Dock и папкой обмена. |
| [1.0.5](https://github.com/dnsankin/arcalink/releases/tag/1.0.5) | 10.10.2026 | Исправлено восстановление авторизации после сетевых сбоев и параллельных запросов. Улучшены сообщения об ошибках входа; временные сбои сохраняют настройки подключения. |

Подробности каждого выпуска доступны по ссылке версии. В 1.0.6–1.0.8 механизм синхронизации заметок не менялся.

### Аккаунт, подключение и тарифы

Для работы нужны аккаунт ArcaLink и интернет. Плагин подключается к `https://arcalink.ru` для входа, обнаружения устройств, управления серверными хранилищами, синхронизации, проверки занятого места, совместной работы и получения сообщений из Telegram. На Free сервер помогает устройствам найти друг друга и при необходимости передаёт данные между двумя устройствами онлайн, без сохранения содержимого заметок в облачном хранилище.

| Тариф | Стоимость | Синхронизация и место |
| --- | --- | --- |
| Free | Бесплатно | Оба устройства должны быть онлайн одновременно. Серверное хранилище не предоставляется. |
| Begin | 100 ₽ за 30 дней | 300 МБ серверного хранилища, общие папки. Устройства могут синхронизироваться в разное время. |
| Pro | 250 ₽ за 30 дней | 1 ГБ серверного хранилища, общие папки, одновременное редактирование и до трёх приглашённых участников. |

Для получения сообщений из Telegram нужны платный тариф и настроенный личный бот. Поддерживаются текст, фотографии и вложения голосовых сообщений; распознавание речи не выполняется. Перед оплатой проверьте действующие условия на сайте ArcaLink: они имеют приоритет.

Если оплаченный период закончился, аккаунт переходит на Free с предупреждением. Локальные файлы и настройки подключения сохраняются. Серверные хранилища сохраняются **14 дней после перехода**, затем удаляются. Продлите тариф в этот период, чтобы восстановить доступ к облачной копии. Для обмена на Free оба устройства должны быть онлайн.

Плагин не содержит клиентской аналитики и рекламы. Сервер ArcaLink обрабатывает необходимые для работы сервиса сведения об аккаунте, устройствах, подписке, хранилищах и синхронизации. Подробнее — в [пользовательском соглашении ArcaLink](https://arcalink.ru/user-agreement).

### Данные и шифрование

Для личных хранилищ доступно сквозное шифрование, если оно включено при настройке. При выключенном шифровании сервер может читать содержимое личных заметок. Совместные заметки, прежний формат общих папок и сообщения из Telegram доступны серверу. В новом режиме для общей папки можно включить собственное сквозное шифрование и передавать ключи участникам после проверки отпечатков устройств. Ключ личного хранилища сам по себе не защищает совместную работу.

Сохраняйте собственные резервные копии важных заметок: сервис не заменяет резервную копию и не гарантирует полную историю каждой заметки. Не включайте одновременно другой плагин синхронизации всего хранилища.

### Общие папки нового режима

Новые общие папки создаются в этом режиме. Перенос существующей папки запускается вручную в настройках общих папок. Если сервис недоступен, создание папки показывает ошибку подключения.

После запуска можно закрыть настройки и продолжить работу: файлы загружаются в фоне, пока Obsidian открыт. Приглашения по email принимаются или отклоняются в плагине. В карточке папки видны владелец, участники и права; владелец меняет роли и отзывает доступ, участник может выйти, сохранив локальные файлы.

Папка использует отдельное серверное хранилище и при необходимости собственный ключ шифрования. Перенос проверяет содержимое и сохранённые версии перед переключением; затем прежний серверный источник очищается. Во время переноса нужны временные копии, а локальные резервные версии сохраняются для проверки. Место учитывается в общей квоте владельца.

«Сверить прежние копии» объединяет доступные личные и общие истории после отдельного подтверждения. Несовместимые данные останавливают перенос. «Прекратить общий доступ» возвращает папку в обычную синхронизацию и закрывает доступ участников. Уже скачанные файлы остаются у получателей; для защиты будущих изменений после отзыва доступа смените ключ.

После удаления серверной копии по сроку хранения владелец может явно восстановить её с устройства с полным локальным кэшем. Оплата сама по себе удалённую копию не восстанавливает. Сохраняйте собственные резервные копии.

### Исключение папок

В разделе **Синхронизация → Исключённые папки → Выбрать папки** папки показаны деревом с поиском и двумя галочками:

- **Зелёная «Локально»** — включён обмен на этом устройстве. Снимите её, чтобы исключить папку только здесь; остальные устройства продолжают обмен.
- **Красная «Облако»** — включены облачная копия и обмен на всех устройствах. Снятие требует расчёта и отдельного подтверждения: серверные копии выбранной папки удаляются, локальные файлы на устройствах сохраняются.

Без ранее сохранённых исключений обе галочки включены. Вложенные папки наследуют исключение родителя; для возврата в обмен измените правило родителя. Общее исключение временно отключает локальную галочку, сохраняя независимый локальный выбор. Недоступные галочки показаны серыми.

Общее правило применяется и к устройствам, которые были отключены: перед следующим обменом они получают актуальные исключения. Обновите плагин на всех устройствах; старые версии не смогут продолжить обмен хранилища с общими исключениями. Во время применения правил обмен может быть временно приостановлен.

Выбор можно изменить. После снятия общего исключения локальные файлы снова участвуют в синхронизации и могут занять место в облаке. Независимые локальные исключения других устройств сохраняются. Общие папки и совместные заметки управляются отдельно; пересекающуюся с ними папку выбрать для общей очистки нельзя. Общее исключение также приостанавливает импорт соответствующих файлов из Telegram, но не удаляет оригиналы Telegram.

Для некоторых существующих хранилищ перед первым общим исключением требуется проверка режима шифрования. Если сервер не может её выполнить, изменение не применяется и облачная копия не удаляется. Локальные исключения остаются доступны.

### Статус на смартфоне

Над открытой заметкой показана плашка ArcaLink: подключение, обмен, отсутствие сети, пауза или сообщение, требующее внимания. Нажмите её, чтобы открыть подробности и настройки синхронизации. На Free отдельно показано ожидание второго устройства.

Зелёное «Подключено» означает доступность соединения, а не завершение передачи всех файлов. Стрелки ↑/↓ показывают счётчики обмена за текущий сеанс; это не количество полностью синхронизированных файлов.

### Язык интерфейса

Переключатель находится **вверху настроек плагина**. Доступны **«Как в Obsidian»**, **«Русский»** и **«English»**. Выбор сохраняется для плагина; настройки и уведомления используют выбранный язык.

### Публичные страницы заметок

В контекстном меню опубликованной Markdown-заметки выберите «Обновить публикацию» или «Снять с публикации». Снятие требует подтверждения. Для первой публикации выберите «Публикация в интернете…». Этот пункт также проверяет статус страницы, пока загружается список публикаций. Перед публикацией проверьте предпросмотр и список вложений. Страница и скачивание файлов доступны всем, у кого есть ссылка, даже при выключенной индексации. Изменения публикуются вручную; командой «Управление публичными заметками» можно скопировать ссылку или отозвать страницу.

Для зашифрованного хранилища выбранные вложения сохраняются отдельной открытой копией. Для незашифрованного можно выбрать копию или чтение исходных серверных файлов без дублирования. Изменение/удаление исходника или очистка облачного хранилища может сделать вложение недоступным до обновления публикации. Одинаковые публичные оригиналы аккаунта хранятся один раз. Другие заметки не публикуются автоматически; шифрование исходного vault не меняется.

Размер ограничен квотой хранилища. Уникальные публичные копии и резервы загрузок занимают общую квоту; одинаковые копии учитываются один раз. До 100 вложений на страницу и 100 страниц на аккаунт. Крупный файл читается клиентом целиком по одному; доступная память устройства может ограничить его обработку. Локальное превью вложений больше 2 МиБ отключено. Поддержка видео зависит от кодека браузера. Отзыв не удаляет уже скачанные посетителями файлы.

### Установка

После принятия ArcaLink Sync в каталог сообщества Obsidian:

1. Откройте **Настройки → Сторонние плагины**.
2. Нажмите **Обзор** и найдите **ArcaLink Sync**.
3. Установите и включите плагин.
4. Откройте его настройки, войдите в аккаунт и явно подключите локальное хранилище в режиме, доступном на вашем тарифе.
5. После сохранения первого подключения перезапустите Obsidian через предложенный диалог, чтобы начать синхронизацию. Можно перезапустить позже: сохранённое подключение будет использовано при следующем запуске.

### Сборка из исходников

Публичный репозиторий содержит только плагин и необходимые для сборки ресурсы. Сборка скачивает закреплённую версию исходников Self-hosted LiveSync, проверяет SHA-256 архива и устанавливает зависимости по сохранённым lock-файлам. Исходники сервера и сайта ArcaLink в этот репозиторий не входят.

Установите Node.js 22 и npm, затем выполните:

```sh
npm ci
npm run build
npm run check
```

Сборка создаёт `main.js`, `manifest.json` и `styles.css` в корне репозитория. Разрабатывайте и проверяйте изменения только в отдельном тестовом хранилище.

### Поддержка

Сайт: [arcalink.ru](https://arcalink.ru). Почта: [dnsankin@yandex.ru](mailto:dnsankin@yandex.ru).

### Авторские права, исходный код и лицензия

Copyright (C) 2026 ИП Санкин Денис Николаевич — изменения и собственные компоненты ArcaLink.

ArcaLink Sync использует и изменяет код [Self-hosted LiveSync](https://github.com/vrtmrz/obsidian-livesync), Copyright (c) 2021 vorotamoroz, распространяемый по лицензии MIT. Закреплённая ревизия исходного проекта и уведомления о лицензиях зависимостей включены в исходники и материалы релиза.

Изменения ArcaLink и объединённая поставка плагина распространяются по [GNU General Public License version 3 only](./LICENSE) (`GPL-3.0-only`). Авторские права третьих лиц и уведомления об их разрешительных лицензиях сохраняют силу для соответствующих компонентов.

## English

ArcaLink Sync synchronizes Obsidian notes between devices through the ArcaLink service. It supports personal vaults, shared folders, collaborative editing, optional encryption for personal notes, and importing messages and attachments from Telegram.

The [Android companion](https://arcalink.ru/android) provides note and task-list widgets, quick entries, photos and voice. Mobile assistant settings can add its APK from any device to the shared exchange folder; devices syncing that folder receive the file. Android installation remains manual. In version 1.0.30, a compatible companion can transfer ordinary files itself after connection approval in both apps. The plugin continues to handle shared folders and collaborative notes; Free requires an available second device.

## Version history

**1.0.61**, 2026-12-10 — Settings now show a storage breakdown. Deleted files stop counting against the quota when the owner’s client confirms which chunks are no longer needed. The server keeps those chunks for at least 30 days after confirmation. Before uploading file metadata, the client checks that the chunks are available in the cloud and uploads missing ones from the local database.

**1.0.60**, 2026-12-10 — Mobile live sync can send edits to the open Markdown note (up to 256 KiB) ahead of large attachments. Priority applies to unencrypted personal vaults when the server revision is in the note’s history. Mobile uploads now use batches of up to four records.

**1.0.59**, 2026-12-10 — Use the file or editor context menu to publish a note, update its existing page at the same URL, or unpublish it after confirmation. Settings still lists public pages and lets you copy their links.

**1.0.58**, 2026-12-03 (manual installation build) — Compatible Companion versions can read notes, tasks, Exchange files and permitted attachments over Free/P2P without launching Obsidian on the phone. Reads require a reachable receiver and permission in Companion settings.

**1.0.56**, 2026-12-02 — Fixed attachment verification when publishing notes with files of 512 MiB or larger. Preview now accepts links to synced SKP models of this size.

**1.0.55**, 2026-11-30 — Personal sync now defaults to 2 GiB per file. The update migrates previous limits of 50 and 300 MiB to 2,048 MiB. For files larger than 300 MiB, the plugin checks available ArcaLink cloud storage before processing the upload. When space is insufficient or the check is unavailable, the file stays on the device.

**1.0.54**, 2026-11-26 — shared-folder initial sync recovery is available in the directory release. Save copies of conflicting revisions and select one in folder settings. Verified progress survives a restart. The directory build is reproducible from the public source.

**1.0.53** (release candidate), 2026-11-26 — when a shared folder’s initial sync encounters a conflict, its settings show the file path and available revisions. Owners and editors can save a copy and select a revision. Verification resumes when another device resolves the conflict. Matching local events clear without uploading the file again, and polling an unchanged queue no longer rewrites its snapshot.

**1.0.52**, 2026-11-25 — local backups on Mac skip previously checked, unchanged files when reopening a vault. The first launch after updating runs a full scan. The status indicator checks for conflicts when the active note or error state changes, and log messages are processed in batches. This reduces background work while a note is open.

**1.0.51**, 2026-11-20 — when a shared-folder deletion has no local database record, ArcaLink checks the server. A confirmed deletion clears the queue entry. The check survives disconnection and restart. If a version still exists on the server, review it in Shared folders.

**1.0.50**, 2026-11-19 — the desktop status bar shows a single colored dot. Open ArcaLink settings to see sync progress, queue counts and messages. Local backups process existing files once at startup and avoid scanning the entire block directory for each note during a background snapshot.

**1.0.49**, 2026-11-19 — optional attachment publication, downloads for ZIP and arbitrary file types, streaming uploads within account quota. Fixed shared-folder recovery completion and a blue indicator with empty queues. File conflicts remain visible as warnings on working connections.

**1.0.48**, 2026-11-19 — synced deletions fall back to the vault trash when Windows system trash is unavailable. File removal is verified. Startup replays persisted deletions. Shared folders with an existing ledger resume normal reconciliation. A blocked shared folder shows an error indicator.

**1.0.47**, 2026-11-16 — compare and resolve conflicts in shared folders. Completed folder sharing jobs disappear from settings. Sync status and reconnection after interruptions have been improved.

**1.0.46**, 2026-11-15 — Shared2 verification skips Finder metadata and resumes for previously connected folders. ArcaLink retries cloud binding requests after HTTP 429 and handles responses without JSON.

**1.0.45**, 2026-11-14 — desktop ArcaLink automatically reconnects LiveSync when the network returns.

**1.0.44**, 2026-11-13 — Android shows local database verification progress and resumes verification from a saved checkpoint. Background sync is opt-in and runs while Obsidian remains alive. Shared2 transferred notes in both directions on a Vivo with Obsidian minimized against a test server.

**1.0.43**, 2026-11-13 — [download ZIP](https://arcalink.ru/downloads/arcalink/community/1.0.43/arcalink-sync.zip). A shared-folder connection can be registered for devices using the same vault. An occupied path requires a choice, and local files are preserved. Devices on the account using this folder must be updated before enabling the connection. If the same folder is already connected to another vault on the device, the new connection waits for a decision. During connection, the plugin shows decoded response bytes processed this session, confirmed file applications, average processing rate, and the time of last progress. Cancellation waits for response-body reading to end before retrying.

Local candidate **1.0.42**, 2026-11-12 — unpublished. Companion is being prepared for its first public release: file sending, checkbox edits and cache refresh run as independent actions. The plugin continues synchronization after Companion stops. To connect for the first time, sign in within Companion and open the vault in Obsidian. The main.js bundle is reduced to 4,240,439 bytes with all nine languages retained. Experimental migration code, tools and tests have been removed; independent actions are retained. Compatibility with previous experimental Companion builds and migration of their state are outside the first-release requirements. Validation results and limitations are recorded in the acceptance report.

Current GitHub Release: **[1.0.41](https://github.com/dnsankin/arcalink/releases/tag/1.0.41)**. Restart Obsidian after updating. Update all devices for the new shared-attachment format. Very large individual files remain subject to device memory.

Version 1.0.12 was withdrawn because of a startup issue. If installed, update to 1.0.14; connection settings are retained.

| Version | Date | Changes |
| --- | --- | --- |
| [1.0.41](https://github.com/dnsankin/arcalink/releases/tag/1.0.41) | 2026-11-10 | After an interruption, the owner’s device skips rereading shared-folder revisions whose verified contents still match the file on disk. |
| [1.0.40](https://github.com/dnsankin/arcalink/releases/tag/1.0.40) | 2026-11-09 | Shared folders connect at their original path on another device owned by the same account. If that path already contains files, connection stops and preserves the local versions. |
| [1.0.39](https://github.com/dnsankin/arcalink/releases/tag/1.0.39) | 2026-11-09 | On a new device, the green checkbox in Folder exclusions opens the picker for an empty local folder. Once connected, the checkbox controls sync on that device. |
| [1.0.38](https://github.com/dnsankin/arcalink/releases/tag/1.0.38) | 2026-11-09 | LiveSync starts downloading immediately when a member connects an empty folder and resumes after interruptions. The indicator shows shared-folder activity separately from the Free plan’s wait for a second device. |
| [1.0.37](https://github.com/dnsankin/arcalink/releases/tag/1.0.37) | 2026-11-09 | After accepting an invitation, the folder picker closes as soon as the connection is saved. Files sync in the background. Shared folders are marked in the exclusions list. The green checkbox pauses sync on the current device, and the red checkbox indicates a separate database. |
| [1.0.36](https://github.com/dnsankin/arcalink/releases/tag/1.0.36) | 2026-11-09 | Shared folders use LiveSync’s standard offline scan with separate state for each database. Restarts skip verified files, identical incoming files stay in place, and the status indicator shows pending uploads and downloads. |
| [1.0.35](https://github.com/dnsankin/arcalink/releases/tag/1.0.35) | 2026-11-05 | Fixed a PouchDB error that could stall processing of downloaded shared-folder changes. |
| [1.0.34](https://github.com/dnsankin/arcalink/releases/tag/1.0.34) | 2026-11-05 | Enabled the new shared-folder service. Content transfers in the background with progress while Obsidian is open; the status also identifies verification after copying. Unavailable service admission reports a connection failure before creating a shared folder. Pre-write backups take priority over queued background snapshots. Fixed verification of long revision chains during local database preparation. |
| [1.0.33](https://github.com/dnsankin/arcalink/releases/tag/1.0.33) | 2026-11-04 | Backups preserve intermediate versions during concurrent writes. Cleanup reclaims evicted backup blocks, and large-file comparison bounds text reads. |
| [1.0.32](https://github.com/dnsankin/arcalink/releases/tag/1.0.32) | 2026-11-03 | Added local backups and version history, with side-by-side text comparison and shared scrolling. |
| [1.0.31](https://github.com/dnsankin/arcalink/releases/tag/1.0.31) | 2026-11-02 | Fixed conflict checks for large attachments returned as decoded buffers. Cancelling Companion setup resumes the existing plugin engine without reloading plugin code. Reduced main.js below 5 MB. |
| [1.0.30](https://github.com/dnsankin/arcalink/releases/tag/1.0.30) | 2026-11-01 | Companion pairing, code comparison and ordinary-file handoff; persistent How to use help. Support for the new shared-folder service mode: background migrations, email invitations, independent encryption and verified keys, legacy-copy reconciliation, unsharing and server-copy restoration. The service enables this mode separately; existing folders migrate manually. |
| [1.0.29](https://github.com/dnsankin/arcalink/releases/tag/1.0.29) | 2026-10-28 | Get the Android companion from any device into the shared exchange folder without selecting a phone. Shorter description and an explicit browser action for the download link. Shared-directory deletion now propagates to participants and late downloads cannot recreate removed files. |
| [1.0.28](https://github.com/dnsankin/arcalink/releases/tag/1.0.28) | 2026-10-28 | Bounded memory use while restoring large desktop attachments; blue transfer activity indicator. Excluded local folders can be moved to the vault trash from one card. Folder picker starts collapsed. |
| [1.0.27](https://github.com/dnsankin/arcalink/releases/tag/1.0.27) | 2026-10-27 | Fixed Android out-of-memory crashes while restoring large attachments through sequential chunk decoding. Added an additive shared-folder rescan action to upload missing local files without replacing existing shared files. |
| [1.0.26](https://github.com/dnsankin/arcalink/releases/tag/1.0.26) | 2026-10-27 | Shared folders: removed pilot caps of 100 files, 1 MiB per file and 4 MiB per folder; owner storage quota still applies. Attachments use verified resumable chunk transfers; large folder metadata updates are also chunked. |
| [1.0.25](https://github.com/dnsankin/arcalink/releases/tag/1.0.25) | 2026-10-26 | Stop sharing restores ordinary vault synchronization while preserving files and revoking participant access. Access actions now use an explicit confirmation button instead of typed words. |
| [1.0.24](https://github.com/dnsankin/arcalink/releases/tag/1.0.24) | 2026-10-26 | Shared folders are available on every active paid plan, including Begin. Server entitlement checks and plugin controls updated; participant limits preserved. |
| [1.0.23](https://github.com/dnsankin/arcalink/releases/tag/1.0.23) | 2026-10-26 | Shared folders: grouped cards with owner, permissions and invitations; folder tree picker; participants can leave while preserving local files. |
| [1.0.22](https://github.com/dnsankin/arcalink/releases/tag/1.0.22) | 2026-10-26 | Diagnostic recommendations, including chunk size, no longer open automatically. Required checks and manual diagnostics remain available; synchronization settings are unchanged. |
| [1.0.21](https://github.com/dnsankin/arcalink/releases/tag/1.0.21) | 2026-10-26 | Manage shared-folder access in settings: participants and roles, role changes, participant removal and invitation revocation. Removed the collaborative-note controls from settings. |
| [1.0.20](https://github.com/dnsankin/arcalink/releases/tag/1.0.20) | 2026-10-25 | The Publications icon glows green when an active page exists and clears after the last publication is revoked. |
| [1.0.19](https://github.com/dnsankin/arcalink/releases/tag/1.0.19) | 2026-10-25 | Update publication action on each page in settings and publication management. Opens the original note for preview and preserves its public URL. |
| [1.0.18](https://github.com/dnsankin/arcalink/releases/tag/1.0.18) | 2026-10-25 | Successful publication replaces the long form with a visible link, copy and close actions. The publish button shows progress while saving. |
| [1.0.17](https://github.com/dnsankin/arcalink/releases/tag/1.0.17) | 2026-10-25 | Removed the 100-attachment limit for note publications. Storage quota checks remain in place. |
| [1.0.16](https://github.com/dnsankin/arcalink/releases/tag/1.0.16) | 2026-10-24 | Publications settings show public pages and revocation controls. Chunked uploads replace the 32 MiB limit with the storage quota. Unique public copies and unfinished uploads count toward the shared quota. Large references stream without a permanent copy. |
| [1.0.15](https://github.com/dnsankin/arcalink/releases/tag/1.0.15) | 2026-10-24 | Publish a selected note as a public page with preview, manual updates and revocation. Photos enlarge and download; videos play inline. Choose source files or independent copies for unencrypted attachments; encrypted vaults require public copies. Public originals are deduplicated. |
| [1.0.14](https://github.com/dnsankin/arcalink/releases/tag/1.0.14) | 2026-10-19 | Phones now show connection and sync status above the note. Tap for details and sync settings. Free separately shows when it is waiting for another device. Available in Russian and English; the sync mechanism is unchanged. |
| [1.0.13](https://github.com/dnsankin/arcalink/releases/tag/1.0.13) | 2026-10-19 | Restored startup and settings access for existing vaults. Folder selection is now a searchable tree: green enables sync on this device, red enables the cloud copy and sync on all devices. Clearing a checkbox excludes the folder; cloud changes require confirmation. Saved settings and independent local exclusions are retained. |
| [1.0.12](https://github.com/dnsankin/arcalink/releases/tag/1.0.12) | 2026-10-18 | Added folder selection in Sync settings: exclude on this device, or exclude everywhere and remove the cloud copy. Removal requires a preview and confirmation; local files are kept. Workspace-wide rules work on Free and paid plans, survive plan changes, and can be removed. |
| [1.0.11](https://github.com/dnsankin/arcalink/releases/tag/1.0.11) | 2026-10-16 | Added guidance in Sync settings about Android background operation and the current per-file size limit on this device. Clarified the difference from the storage quota and separate limits for shared folders/Telegram. Available in Russian and English; sync behavior and settings are unchanged. |
| [1.0.10](https://github.com/dnsankin/arcalink/releases/tag/1.0.10) | 2026-10-14 | Fixed a false “module failure” cancellation during simultaneous sync starts. Concurrent starts share one connection preflight; real failures still block sync. Late results after a connection change or plugin unload are ignored. |
| [1.0.9](https://github.com/dnsankin/arcalink/releases/tag/1.0.9) | 2026-10-14 | Cloud files left incomplete after a network interruption remain queued and retry with increasing delays. The queue survives restarts. Each attempt checks the current revision; a newer revision or deletion cancels the old attempt. |
| [1.0.8](https://github.com/dnsankin/arcalink/releases/tag/1.0.8) | 2026-10-14 | Restored the exchange-folder status-bar button. Missing folders, including nested folders, are created when opened. Added a Quit application tray action. |
| [1.0.7](https://github.com/dnsankin/arcalink/releases/tag/1.0.7) | 2026-10-13 | White tray icon on macOS. Restored the exchange-folder menu action, including the previously saved path and clear messages when the folder opens or does not exist. |
| [1.0.6](https://github.com/dnsankin/arcalink/releases/tag/1.0.6) | 2026-10-13 | Mobile startup connection warnings wait 15 seconds and disappear if the connection recovers. Fixed closing the window to the tray on Windows; added Dock visibility and exchange-folder controls. |
| [1.0.5](https://github.com/dnsankin/arcalink/releases/tag/1.0.5) | 2026-10-10 | Fixed authentication recovery after network failures and concurrent requests. Improved sign-in errors; temporary failures preserve connection settings. |

Follow each version link for full release notes. Versions 1.0.6–1.0.8 do not change the note synchronisation mechanism.

## Account, network, and paid features

An ArcaLink account and an internet connection are required. The plugin connects to `https://arcalink.ru` to authenticate the account, discover devices, manage server vaults, synchronize data, check storage usage, provide collaboration, and receive Telegram imports. Free uses server signalling and, when needed, a relay to transfer notes between two online devices without retaining their contents in cloud storage.

| Plan | Price | Synchronization and storage |
| --- | --- | --- |
| Free | Free | Two devices must be online together; no cloud storage. |
| Begin | 100 RUB per 30 days | 300 MB of cloud storage and shared folders; devices can synchronize at different times. |
| Pro | 250 RUB per 30 days | 1 GB of cloud storage, shared folders, simultaneous editing, and up to three invited participants. |

Telegram import requires a paid plan and a configured personal bot. It accepts text, photos, and voice-message attachments; it does not transcribe speech. The current conditions shown before payment on the ArcaLink website take precedence.

When a paid plan expires, the account switches to Free with a warning. Local files and connection settings are preserved. Server vaults are retained for 14 days after the switch and then deleted; renew within that period to restore cloud access. Free transfers require both devices online.

The plugin contains no client-side analytics or advertising. Account, device, subscription, storage, and synchronization data required to provide the service is processed by the ArcaLink server. See the [ArcaLink User Agreement](https://arcalink.ru/user-agreement).

## Data and encryption

Personal vaults can use end-to-end encryption when encryption is enabled during setup. If encryption is disabled, the server can read personal note contents. Shared notes, legacy shared folders and Telegram imports can be read by the server. In the new mode, a shared folder can use independent end-to-end encryption, with keys delivered after device-fingerprint confirmation. Personal-vault encryption alone does not protect collaboration.

Keep independent backups of important notes: the service is not a backup and does not guarantee complete history for every note. Do not enable another whole-vault synchronization plugin for the same vault at the same time.

## New shared-folder mode

New shared folders use this service mode. Existing folders migrate through an explicit action in shared-folder settings. If the service is unavailable, folder creation reports a connection failure.

After starting a transfer, close settings and continue working: files transfer in the background while Obsidian stays open. Email invitations are accepted or declined inside the plugin. A folder card shows its owner, participants and permissions; owners can change roles and revoke access, and participants can leave while keeping local files.

Each folder uses an independent server database and can have its own encryption key. Migration verifies contents and retained versions before switching authority, then cleans up the retired server source. Temporary copies are required during migration; local safety versions remain available for review. Storage counts against the owner's overall quota.

Reconcile previous copies merges available personal and shared histories after separate confirmation. Incompatible data stops the migration. Stop sharing returns the folder to ordinary vault synchronization and removes participant access. Recipients keep previously downloaded files; rotate the key after revocation to protect future changes.

After retention deletes a server copy, its owner can explicitly restore it from a device with a complete local cache. Payment alone does not recreate erased data. Keep independent backups.

## Folder exclusions

Open **Sync → Excluded folders → Choose folders** for a searchable folder tree with two checkboxes:

- **Green “On this device”** — sync is enabled on this device. Clear it to exclude the folder here; other devices keep syncing it.
- **Red “Cloud”** — the cloud copy and sync on all devices are enabled. Clearing it requires a preview and explicit confirmation: selected server copies are removed and local files on devices are kept.

Both checkboxes start enabled unless exclusions were already saved. Children inherit their parent's exclusion; change the parent rule to include them again. A common exclusion disables the effective local checkbox while retaining the independent local preference. Unavailable checkboxes are grey.

Offline devices receive the current rules before exchanging data again. Update the plugin on every device: older versions cannot keep exchanging data for a workspace with common exclusions. Synchronization may pause briefly while rules are applied.

Rules can be changed. Removing a common exclusion lets local files sync again and consume cloud space. Independent local exclusions on other devices are kept. Shared folders and collaborative notes are managed separately; folders overlapping them cannot be selected for workspace-wide cleanup. A common exclusion also pauses import of matching Telegram files, without deleting Telegram originals.

Some existing vaults need their encryption mode verified before the first workspace-wide exclusion. If the server cannot complete that check, the change is not applied and the cloud copy is not removed. Local exclusions remain available.

## Phone sync status

A bar above the open note shows the ArcaLink connection, data exchange, offline state, pause, or an issue needing attention. Tap it for details and sync settings. Free separately indicates when it is waiting for another device.

A green “Connected” label means a connection is available; it does not confirm that every file has finished transferring. The ↑/↓ arrows show data-exchange counters for the current session, not the number of fully synchronised files.

## Interface language

The language selector is at the top of the plugin settings. Choose **Same as Obsidian**, **Русский**, or **English**. The preference is saved for this plugin and settings and notifications use the selected language.

## Public note pages

Right-click a published Markdown note to choose “Update publication” or “Unpublish”. For a new page, choose “Web publication…”, inspect the preview and attachments, then confirm. “Web publication…” also checks the page status while the publication list is loading. Anyone with the link can read the page and download attachments, even with indexing disabled. Updates are manual. To take a page offline, choose “Unpublish” in the same menu and confirm. Use “Manage public notes” to copy links or revoke pages.

Encrypted vaults require separate unencrypted copies of selected attachments. For unencrypted vaults, choose independent copies or read existing server files without duplication. Changing/deleting source files or clearing cloud storage may make attachments unavailable until the publication is updated. Identical public originals are stored once per account. Other notes are not published automatically; source-vault encryption is preserved.

Size is bounded by the storage quota. Unique public copies and upload reservations consume the shared quota; duplicate copies count once. Up to 100 attachments per page and 100 pages per account. The client reads one complete file at a time, so device memory may limit processing. Local media previews above 2 MiB are omitted. Video playback depends on browser codecs. Revocation cannot remove copies already downloaded by visitors.

## Installation

After ArcaLink Sync is accepted into the Obsidian Community directory:

1. Open **Settings → Community plugins**.
2. Select **Browse** and search for **ArcaLink Sync**.
3. Install and enable the plugin.
4. Open its settings, sign in, and explicitly connect the local vault using the mode available on your plan.
5. After the first connection is saved, use the restart prompt to restart Obsidian and start synchronization. You can choose to restart later; the saved connection will be used on the next launch.

## Build from source

The public repository contains only the plugin and the assets needed to build it. It downloads a pinned, SHA-256-verified Self-hosted LiveSync source archive and installs dependencies from committed lockfiles. It does not include the ArcaLink server or website.

With Node.js 22 and npm installed, run:

```sh
npm ci
npm run build
npm run check
```

The build generates `main.js`, `manifest.json`, and `styles.css` in the repository root. Develop and test only in a separate test vault.

## Support

Visit [arcalink.ru](https://arcalink.ru) or email [dnsankin@yandex.ru](mailto:dnsankin@yandex.ru).

## Copyright, upstream code, and license

Copyright (C) 2026 ИП Санкин Денис Николаевич for the ArcaLink modifications and original components.

ArcaLink Sync uses and modifies code from [Self-hosted LiveSync](https://github.com/vrtmrz/obsidian-livesync), Copyright (c) 2021 vorotamoroz, under the MIT License. The pinned upstream revision and bundled dependency notices are included with the source and release materials.

ArcaLink modifications and the combined plugin distribution are provided under the [GNU General Public License version 3 only](./LICENSE) (`GPL-3.0-only`). Existing third-party copyrights and permissive license notices remain in force for their respective components.
