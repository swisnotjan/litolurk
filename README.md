# Литолурк · Litolurk

Игра на русском и английском языках об экспедиции на меняющийся остров. Высаживайтесь на берег, распределяйте три действия между исследователями и решайте, когда рисковать припасами ради боя с идолом.

Откройте ссылку GitHub Pages в разделе **About** и выберите **Обучение**. Для победы наберите 20 опыта, высвободите три идола или останьтесь последним отрядом. В экспедиции участвуют от одного до трёх соперников под управлением компьютера.

Explore a shifting island in a turn-based expedition for one player and up to three computer rivals. Choose **EN → Tutorial** for three guided turns. The game works with touch, mouse and keyboard. It saves locally in your browser.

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
