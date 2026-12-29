# Литолурк · Litolurk

Игра на русском и английском языках об экспедиции на меняющийся остров. Высаживайтесь на берег, распределяйте три действия между исследователями и решайте, когда рисковать припасами ради боя с идолом.

Откройте игру в разделе **About** и выберите **Обучение**. Для победы наберите 20 опыта, высвободите три идола или останьтесь последним отрядом. Против вас играют от одного до трёх ботов.

![Четыре отряда на острове](media/island.png)

Explore a shifting island in a turn-based expedition for one player and up to three computer rivals. Choose **EN → Tutorial** for three guided turns. The game works with touch, mouse and keyboard. It saves locally in your browser.

## Управление · Controls

| | Русский | English |
|---|---|---|
| 1–5 | Выбрать исследователя | Select an explorer |
| ← ↑ → ↓ · Enter | Выбрать клетку и шагнуть | Select a tile and step |
| V | Свернуть или вернуть панель | Fold or restore a panel |
| J | Хроника ходов | Turn history |
| 0 | Показать весь остров | Reset the camera |

Колесо или жест двумя пальцами меняет масштаб. Удерживайте клетку или нажмите правую кнопку мыши, чтобы осмотреть её. На странице `encounter.html` можно сразу попробовать бой с идолом воды. Эта страница не читает и не перезаписывает сохранение основной игры.

Scroll or pinch to zoom. Long press or right-click a tile to inspect it. Open `encounter.html` on the same site for a playable encounter with the Water idol. The encounter stays in its own tab and leaves the main save untouched.

## Карты · Cards

На странице `decks.html` можно рассмотреть все 17 карт. Выберите карту и нажмите на неё ещё раз, чтобы увидеть рубашку. Листайте карты стрелками или смахиванием. Число у печати показывает, сколько таких карт в начале партии.

Visit `decks.html` to browse all 17 designs. Select a card, then tap it to see the back. Swipe or use the arrow keys to browse. The number beside each seal gives the initial copy count.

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
