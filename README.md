# Литолурк · Litolurk

Откройте ссылку в разделе **About** репозитория, чтобы сыграть в браузере. Игра доступна на русском и английском языках.

Ведите экспедицию по острову. У отряда три общих действия на ход. Решайте, когда отправить исследователя за рудой, построить ферму или рискнуть припасами в бою с идолом. Для победы наберите 20 опыта, высвободите три идола или останьтесь последним отрядом.

**Играть** открывает остров. Коснитесь подсвеченной клетки у воды или перетащите флажок. Повторное нажатие в углу меняет берег. Карандаш под заголовком открывает выбор соперников, фракции и кода острова. Можно начать с **Обучения** и продолжить ту же партию после трёх ходов.

![Четыре отряда на острове](media/island.png)

Open the website in the repository’s **About** section to play in your browser.

Lead an expedition against one to three computer rivals. Share three actions each turn between exploration, construction and combat. Reach 20 XP, release three idols, or be the last team standing.

Choose **EN → Play**. Tap the coast or drag your flag. Tap a corner again to switch sides. The pencil opens team, difficulty and island options. For a guided start, try **Tutorial** and keep playing after the first three turns.

## Управление · Controls

| | Русский | English |
|---|---|---|
| 1–5 | Выбрать исследователя | Select an explorer |
| ← ↑ → ↓ · Enter | Выбрать место или клетку и подтвердить | Choose a landing spot or tile and confirm |
| Shift+Enter | Осмотреть выбранную клетку | Inspect the highlighted tile |
| Z · Ctrl+Z | Отменить безопасное действие | Undo a safe action |
| Пробел · Space | Завершить ход или бросить кубики | End turn or roll dice |
| B · C · F | Строительство, лагерь, заклинание | Build, camp, spell |
| I · J · H | Запасы, журнал, правила | Supplies, log, field guide |
| V | Свернуть или вернуть панель | Fold or restore a panel |
| 0 | Показать весь остров | Reset the camera |
| Esc | Назад или меню | Back or menu |

Приближайте карту колёсиком или двумя пальцами. Удерживайте клетку или щёлкните правой кнопкой для осмотра. Выберите открытую клетку в нескольких шагах, чтобы увидеть безопасный маршрут и его цену. Такой путь можно отменить целиком. После открытия клетки, броска или вытягивания карты вернуться к предыдущему решению уже нельзя.

Scroll or pinch to zoom. Long press or right-click a tile to inspect it. Select a revealed destination to see a safe route and its cost before committing. You can undo the entire walk during your turn. Revealing a tile, drawing a card or rolling dice locks in earlier actions.

## Сохранение · Saves

Игра сохраняется в браузере. В меню можно скачать партию, а на другом устройстве загрузить её через настройки. Пробный бой с идолом и галерея из 17 карт не затрагивают сохранение.

The game saves in your browser. Use the menu to download your game and Settings to load it on another device. The practice encounter and the gallery of 17 cards leave your main save untouched.

## Local build

Use Node.js 24 and npm.

```sh
npm ci
npm test
npm run build
```

Open `Litolurk.html` directly for offline play. The build also produces `Litolurk-web.zip` for a static host. Run `npm run dev` for development. Run `npm run pages` to refresh the static files in `docs/` before publishing the main branch.

## Credits

The game uses Harlampy Game for both alphabets. The web edition uses Three.js, Lucide, KayKit and Kenney assets, with original illustrations and audio made with ImageGen and Sound. See the [third-party notices](docs/THIRD-PARTY-NOTICES.txt) for the corresponding credits and licenses.
