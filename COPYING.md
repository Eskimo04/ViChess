# Credits and licences

ViChess is licensed under the GNU Affero General Public License v3.0 or later (see [LICENSE](LICENSE)).
It contains or is derived from the following works, each under its own licence.

## Software

| Work | Author | Licence |
| --- | --- | --- |
| [Chesskit](https://github.com/GuillaumeSD/Chesskit), the project ViChess is based on | GuillaumeSD and contributors | AGPL-3.0 |
| [Stockfish](https://github.com/official-stockfish/Stockfish) 19 (in `modules/vichess-stockfish/cpp/stockfish/`, with the small patches listed in `scripts/vendor-stockfish.mjs`) | The Stockfish developers (see its `AUTHORS` file) | GPL-3.0 (see its `Copying.txt`) |
| The Stockfish NNUE network `nn-1a298aa575a0.nnue`, downloaded at build time and bundled in the app | The Stockfish developers | Distributed by the Stockfish project with the engine |
| [chess.js](https://github.com/jhlywa/chess.js) | Jeff Hlywa | BSD-2-Clause |
| React Native, Expo and the other npm dependencies | Their authors | See each package in `node_modules` |

## Sounds

Move, capture and error sounds come from [Lichess](https://github.com/lichess-org/lila) (AGPL-3.0).

## App icon

The knight in the app icon is the "cburnett" knight by Colin M.L. Burnett (GPLv2+). The rest of the icon was
drawn for ViChess (`scripts/build-icons.mjs`).

## Piece sets

These are the piece sets as distributed with Lichess and Chesskit. Some are licensed for **non-commercial use
only** (CC BY-NC-SA, "personal non-commercial use"). If ViChess were ever sold, those sets would have to be
removed.

| Set | Author | Licence |
| --- | --- | --- |
| alpha | Eric Bentzen | Free for personal non-commercial use |
| anarcandy | caderek | CC BY-NC-SA 4.0 |
| caliente | avi | CC BY-NC-SA 4.0 |
| california | Jerry S. | CC BY-NC-SA 4.0 |
| cardinal | sadsnake1 | CC BY-NC-SA 4.0 |
| cburnett | Colin M.L. Burnett | GPLv2+ |
| celtic | Maurizio Monge | MIT |
| chess7 | Style-7 | Freeware |
| chessnut | Alexis Luengas | Apache 2.0 |
| chicago | Benjamin Friedrich | CC BY-ND 4.0 |
| companion | David L. Brown | Freeware |
| cooke | fejfar | CC BY-NC-SA 4.0 |
| dubrovny | sadsnake1 | CC BY-NC-SA 4.0 |
| fantasy | Maurizio Monge | MIT |
| firi | James Faure | CC BY 4.0 |
| fresca | sadsnake1 | CC BY-NC-SA 4.0 |
| gioco | sadsnake1 | CC BY-NC-SA 4.0 |
| governor | Distributed with Lichess | See the Lichess COPYING file |
| horsey | cham, michael1241 | CC BY-NC-SA 4.0 |
| icpieces | sadsnake1 | CC BY-NC-SA 4.0 |
| iowa | Benjamin Friedrich | CC BY-ND 4.0 |
| kiwen-suwi | neverRare | CC BY 4.0 |
| kosal | Distributed with Lichess | See the Lichess COPYING file |
| leipzig | Armando Hernandez Marroquin | Freeware |
| letter | usolando | AGPLv3+ |
| maestro | sadsnake1 | CC BY-NC-SA 4.0 |
| merida | Armando Hernandez Marroquin | GPLv2+ |
| monarchy | slither77 | CC BY-NC-SA 4.0 |
| mpchess | Maxime Chupin | GPLv3+ |
| oslo | Benjamin Friedrich | CC BY-ND 4.0 |
| pirouetti | pirouetti | AGPLv3+ |
| pixel | therealqtpi | AGPLv3+ |
| reillycraig | Reilly Craig | Used with Lichess permission |
| rhosgfx | RhosGFX | CC0 1.0 |
| riohacha | Unknown | Unspecified |
| shapes | flugsio | CC BY-SA 4.0 |
| spatial | Maurizio Monge | MIT |
| staunty | sadsnake1 | CC BY-NC-SA 4.0 |
| symmetric | Arcticpenguins | Used with Lichess permission |
| tatiana | sadsnake1 | CC BY-NC-SA 4.0 |
| xkcd | Randall Munroe | CC BY-NC-SA 2.5 |

The same list is shown in the app under **Settings → About → Piece set credits**.

## Services

Games are read from the public [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api)
and the [Lichess API](https://lichess.org/api). The opening explorer and cloud evaluations come from Lichess.
ViChess isn't affiliated with Chess.com or Lichess.
