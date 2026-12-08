<p align="center">
  <img src="assets/images/icon.png" width="112" alt="ViChess icon">
</p>

<h1 align="center">ViChess</h1>

<p align="center">
  A free, open-source chess companion for iPhone and Android.<br>
  Review your games with Stockfish running on your phone, play the computer, and train the openings you actually play.
</p>

ViChess is a native app built on [Chesskit](https://github.com/GuillaumeSD/Chesskit) by GuillaumeSD. It keeps
Chesskit's features and adds an offline engine, an opening trainer and saved accounts.

## Features

**Analysis**
- Stockfish 19 compiled as native C++ and running inside the app. The full NNUE network is bundled, so
  analysis works offline at full strength.
- Game review with move classifications, accuracy, an evaluation graph and engine lines.
- Free analysis from any position or FEN, plus PGN import from text or a file.

**Your games**
- Link several Chess.com and Lichess accounts and switch between them in one tap.
- Recent games load straight into the review screen.

**Play**
- Play Stockfish at a range of Elo levels, as White or Black.

**Opening trainer**
- **Repertoire builder:** build lines move by move on the board or from the explorer, add notes, or import a PGN.
- **Daily drills** with spaced repetition. You get your own moves to find, and practice mode is always available.
- **Opening explorer:** the Masters database, the Lichess player database (with speed and rating filters), and a
  personal explorer built from your own imported games. The personal explorer works fully offline.
- **Insights:** your score by opening, rating and accuracy trends, repeated opening mistakes, and where your games
  leave your repertoire.
- **Engine check:** runs Stockfish over a whole repertoire and flags dubious moves.

**Make it yours**
- Light and dark app themes, 12 accent colours, many board themes and 41 piece sets.

## Install

There's no App Store or Play Store listing. Download the files from the
[latest release](../../releases/latest):

| File | For |
| --- | --- |
| `ViChess.apk` | Android 7 or later |
| `ViChess.ipa` | iPhone or iPad with iOS 16.4 or later. It's unsigned, so you sideload it as described below. |

### Android

1. Open `ViChess.apk` on your phone.
2. Allow installing apps from your browser or file manager when Android asks.

### iPhone (no Mac or paid Apple account needed)

The IPA is unsigned. A sideloading tool signs it with your own free Apple ID while installing it.

**Option A: Sideloadly (Windows or macOS)**

1. Install [Sideloadly](https://sideloadly.io).
   - On Windows, you also need the **non-Microsoft-Store** versions of iTunes and iCloud from apple.com.
2. Connect your iPhone with a cable, drag `ViChess.ipa` into Sideloadly, enter your Apple ID and press **Start**.
3. On the iPhone, trust your Apple ID under **Settings → General → VPN & Device Management**.
4. On iOS 16 or later, turn on **Settings → Privacy & Security → Developer Mode** and restart the phone.

**Option B: AltStore or SideStore**

1. Install [AltStore](https://altstore.io) (which needs AltServer on a computer) or [SideStore](https://sidestore.io)
   (which refreshes on the phone itself).
2. Open `ViChess.ipa` with it.

**Good to know**
- Apps signed with a free Apple ID **expire after 7 days**. Re-sign the app before then with Sideloadly, or let
  AltStore/SideStore refresh it. This keeps your data. If the app does expire, sideloading it again also keeps your
  data.
- A free Apple ID can have at most 3 sideloaded apps installed at once.
- The IPA is about 110 MB, mostly the Stockfish network.

## Your data

Everything stays on your device: games, repertoires, drill progress and settings, in a local SQLite database.
ViChess only talks to:
- the public Chess.com and Lichess APIs, to import games;
- the Lichess opening explorer and cloud evaluations.

Signing in to Lichess is optional. It's only needed for the Lichess player explorer, and it requests no
permissions. **Settings → Data** shows what is stored and can delete it.

## Building from source

You need Node.js 22 and, for Android, JDK 17 and the Android SDK/NDK.

```sh
npm install
npm run fetch-nnue        # downloads the Stockfish network (~100 MB) and checks its SHA-256
npx expo run:android      # build and run on an emulator or a phone
npm run web               # browser preview (uses a smaller WebAssembly Stockfish 18)
```

Checks:

```sh
npx tsc --noEmit
npx expo lint
npm test
```

iOS builds need macOS and Xcode. If you don't have a Mac, use the GitHub Actions workflow below.

### GitHub Actions

[`.github/workflows/build.yml`](.github/workflows/build.yml) type-checks, lints and tests every push. It then builds:
- an Android APK on Linux;
- an unsigned IPA on a macOS runner.

The files appear under each workflow run's **Artifacts**. Pushing a tag such as `v1.0.1` also publishes them as a
release:

```sh
git tag v1.0.1
git push origin v1.0.1
```

**Android signing key.** Without a key, every Android build gets a new throwaway signing key, and Android only
updates an app signed with the same key. To keep updates working without uninstalling:
1. Create one key:
   ```sh
   keytool -genkeypair -keystore vichess.keystore -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -storepass android -keypass android -dname "CN=ViChess"
   ```
2. Base64-encode it and save the result as a repository secret named `ANDROID_KEYSTORE_BASE64`:
   ```sh
   base64 -w0 vichess.keystore
   ```
3. Keep the file safe, and never commit it.

### Project layout

| Path | Contents |
| --- | --- |
| `src/app/` | Screens, using Expo Router's file-based routes |
| `src/components/`, `src/hooks/` | UI building blocks |
| `src/lib/` | Chess logic, analysis, the opening trainer, imports and the database |
| `src/theme/` | App themes, boards and piece sets |
| `modules/vichess-stockfish/` | The native Stockfish module (C++, Swift and Kotlin/JNI) |
| `scripts/` | Network download, Stockfish vendoring, icon and piece rendering |

### About the Stockfish network

Stockfish 19 uses a single NNUE network, `nn-1a298aa575a0.nnue` (about 98.5 MB). It is bundled in the app.
There's no separate "small" network to choose. Because the network is too large to keep in git,
`npm run fetch-nnue` downloads it from the official Stockfish sources and checks its hash.

To update Stockfish:
1. Download a release's source.
2. Run `node scripts/vendor-stockfish.mjs <path-to-extracted-source>`. This copies the engine, applies the small
   patches needed to embed it in an app, and records the new network name.
3. Run `npm run fetch-nnue`.

## Licence

ViChess is free software under the **GNU Affero General Public License v3.0 or later**. See [LICENSE](LICENSE).

It includes Stockfish (GPL-3.0) and artwork and sounds from other projects. See [COPYING.md](COPYING.md) for
the full credits.

ViChess isn't affiliated with Chess.com or Lichess.
