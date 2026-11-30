# Zeta Stage

[한국어](README.ko.md)

A Chrome extension that puts a pixel-art stage next to a zeta chat room and changes the scene to match the chat. It reads the narration and dialogue in each chat bubble to change the place, time of day, and weather, and shows the speaker's expression, mood, and movements such as walking up to someone or hugging them with pixel-art characters. The user does not control anything on the stage, so it only shows what happened in the chat. A word dictionary does the matching with no AI model or external server. Places and props are drawn in code as filled rectangles, and characters are put together from hand-placed sprite parts, so the extension uses no image files.

<p>
  <img src="docs/screenshots/scenes.png" width="720" alt="Six scenes of the stage played from a sample chat">
</p>


## How to use

Install it in Chrome as an unpacked extension.

1. Download this repository with `git clone`, or use Code > Download ZIP on GitHub and unzip it.
2. Open `chrome://extensions` in Chrome and turn on "Developer mode" at the top right.
3. Press "Load unpacked" and pick the folder that has `manifest.json`.
4. Open any chat room on [zeta](https://zeta-ai.io/ko). You don't need to sign in. Starting a chat from a plot is enough.

When a chat room opens, the Zeta Stage panel shows up. It goes in the empty space to the left of the chat column if there is room, and over the top of the chat if there isn't. The first time a room is opened, the past messages are applied all at once without effects so the current place and characters match. After that, each new chat bubble plays one at a time.

| Control | Action |
|---|---|
| Drag the title bar | Moves the panel. The position is remembered |
| Double-click the title bar | Moves it back to the default position |
| 인물 ▾ | Sets each character's look to auto, female, or male |
| 초기화 | Clears this room's stage record and reads the past messages again |
| — | Collapses the panel |

To see the stage without installing the extension, open `demo/index.html` in a browser. The "다음 메시지" button feeds in a hand-written sample chat one line at a time. `demo/characters.html` shows the character part combinations and expressions on one page.


## How it works

**The chat lives in an iframe from another origin.** The body of a zeta chat room page only has one iframe that loads `frame.pingpong.ai`, and the bubbles are drawn inside it. So the extension has two content scripts. `frame.js` inside the iframe only reads bubbles and sends them with `window.top.postMessage`, and `top.js` on the outer page checks the origin and then handles matching and drawing the stage.

**Bubbles are read one `.chat` at a time.** Confirmed messages sit inside `div#message-…`, but a reply that just arrived sits in the regenerate slider (`.swiper-slide-active`) with no id. So for each `.chat` the script climbs to the outermost ancestor and uses the avatar `img[alt]` to find the character and right alignment to find the user. If it is neither, it is narration. Inside `.chat`, `<em>` is the action text and the rest is dialogue. While a reply is streaming, it waits until the text has not changed for 1.4 seconds before sending it. A signature made from the speaker and the text filters duplicates, so a bubble that moves from the slider into a confirmed message does not play twice.

**Matching is a substring dictionary.** `rules.js` has word lists for 11 places, 3 times of day, 3 kinds of weather, 12 emotions, and 6 actions, and `analyzer.js` looks for them in the action text and dialogue. When a word is followed right away by a negation such as "지 않" or "지 못", it is skipped. Action words are written as verb forms so "걷다가" (while walking) does not match "다가가다" (walk up to). Narrator bubbles have a lot of background description like "a crow cawed", so they only change the place, time, and weather and never add an emotion.

```js
const NEGATION = /^[^.!?\n]{0,4}?(지\s*않|지\s*못|지는\s*않|없이|말고)/;
```

**Some emotion words were picked from KOTE.** KOTE is a dataset of 50,000 Korean online comments labeled with 44 emotions. I mapped the 44 emotions to the stage's 12 and pulled 2 to 4 character fragments that showed up unusually often for each emotion from the 40,000 training comments. The candidates included comment topics such as "기레기" (a slur for journalists), so I picked only the emotional expressions by hand and put them in the `kote` field of `rules.js`. The candidates and their numbers are in `data/kote-candidates.txt`. Running `tools/kote-eval.mjs` on the 5,000 held-out test comments prints precision and recall for each emotion.

**Characters are put together from hand-placed parts.** `sprites.js` holds the face, crown, 5 fringes, 5 side and back hair styles, 5 outfits, expressions, and 2 leg poses on a 28x36 grid, written as text. Each part is drawn as the left half only and mirrored, and only cells that must stay on the same side, like highlights, are added separately. After the parts are combined, shadows go on the fringe tips and the inner side hair, and empty cells next to painted ones become the outline. Swapping the palette changes the hair and clothes colors. Finished sprites are baked into small canvases per look and expression and reused.

<p>
  <img src="docs/screenshots/characters.png" width="300" alt="Hair and outfit combinations">
  <img src="docs/screenshots/expressions.png" width="400" alt="Expressions and walking">
</p>

**The look comes from the profile picture and the narration.** `avatar.js` enlarges `?w=48` in the avatar URL to get a bigger picture, finds the skin pixels, and uses the color touching the skin in the upper half of the face as the hair color. Fringe and side hair touch the forehead and cheeks, but a hat does not touch the skin. Long hair and short hair are told apart by how far the hair color goes down beside the face. Gender comes only from how many times "그녀" (she) and "그" (he) appear in that character's narration, because hair length misread short-haired female characters as male. If it is wrong, it can be fixed from the 인물 menu on the panel.

**The stage is a canvas with a logical resolution of 192x112.** Each place draws its floor, walls, and props with rectangles, and props like lamps and candles register a light source. Pools of light are made by laying darkness for the time of day on a separate canvas, erasing it where the lights are, and then adding the light colors back. Messages go into a queue and each one shows for 1.6 seconds, and they move on faster when they pile up. Characters keep a minimum distance from each other, and the name plates spread sideways so they don't overlap. Progress is saved per chat room in `chrome.storage.local`, so reopening a room picks up where it left off.


## Files

| Path | Content |
|---|---|
| `manifest.json` | Extension settings. Adds content scripts to the outer page and to the chat iframe |
| `src/frame.js` | Reads bubbles inside the chat iframe and sends them out |
| `src/top.js` | Panel, message receiving, avatar check calls, and per-room saving |
| `src/rules.js` | Word dictionary for places, times, weather, emotions, and actions |
| `src/analyzer.js` | Turns one message into stage events |
| `src/stage.js` | Stage direction, lighting, and name plates |
| `src/art.js` | 11 places, props, and emote art |
| `src/sprites.js` | Character parts and how they are combined |
| `src/avatar.js` | Estimates hair color, clothes color, and hair length from a profile picture |
| `demo/index.html` | Page that runs only the stage without the extension |
| `demo/characters.html` | List of character parts and expressions |
| `demo/avatars.html` | Page that checks the hair color estimate on collected avatars |
| `data/kote-candidates.txt` | Expression candidates and numbers for each emotion pulled from KOTE |
| `tools/kote-map.mjs`, `tools/kote-candidates.mjs`, `tools/kote-eval.mjs` | KOTE emotion mapping, candidate extraction, and accuracy measurement |
| `tools/browser.mjs`, `tools/cdp.mjs` | Open a test Chrome or Edge with the extension loaded and inspect pages over remote debugging |
| `tools/collect.mjs`, `tools/collect.js`, `tools/coverage.js`, `tools/replay.js` | Collect chat room bubbles, measure the match rate, and replay recent bubbles |
| `tools/avatars.mjs`, `tools/avatar-check.mjs`, `tools/avatar-dump.js`, `tools/avatar-probe.js` | Collect avatar URLs and check the estimates |
| `docs/screenshots/` | Screenshots |

To run the KOTE scripts in `tools/`, put `train.tsv` and `test.tsv` from the [KOTE repository](https://github.com/searle-j/KOTE) in `data/kote/`. `demo/avatars.html` works after collecting avatar URLs with `tools/avatars.mjs`. Real zeta chats and avatars are not included in this repository.


## Credits

- KOTE: MIT licensed Korean emotion dataset by Jeon Duyoung. The `kote` field in `src/rules.js` and `data/kote-candidates.txt` were pulled from it. [KOTE](https://github.com/searle-j/KOTE)


## License

zlib. See [LICENSE](LICENSE).
