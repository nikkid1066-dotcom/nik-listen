# nik-listen

**Nik Listen** combines [OpenTune](https://github.com/justshivv/Opentune)'s music engine & native SwiftUI iOS architecture with the **Spotui** dark design system (`#0B0B0F` background, `#2A2A2A` cards & shortcut grid, `#1ED760` Spotui green accent, `#E8622C` orange avatar badge, `#2E2744` floating mobile MiniPlayer).

## Structure

- `web/` — React 19 + TypeScript + Vite web player & iPhone PWA (`Add to Home Screen`)
  - Spotui Desktop Sidebar + 4x2 Shortcut Grid + Horizontal Carousels + Sticky Search & Browse All tiles
  - Web Audio DSP engine: **15-band Equalizer & AutoEq presets**, **Remix modes** (Slowed + Reverb, Nightcore, Vaporwave, 8D Spatial, Bass Boost, Lo-Fi), **Crossfade**, **Speed & Keep Pitch**, **Loudness Normalization**, **Sleep Timer with fade-out**
  - **LRCLIB Synced Lyrics** (tap any line to seek), **Offline Cache vault**, **Live Radio**, and **Listen Together** rooms
- `api/` — Python 3.11 + Flask backend implementing YouTube Music InnerTube (`browse`, `search`, `suggestions`, `next` radio, `player` stream extraction), JioSaavn 320 kbps AAC addon, LRCLIB synced lyrics, Radio Browser directory, and CORS/Range audio proxy
- `ios/` — Native SwiftUI + `NikListenCore` iOS project (`XcodeGen` `project.yml`, `AVPlayer`, lock-screen & AirPlay controls, synced lyrics, offline downloads, Spotui UI theme)
- `.github/workflows/ios.yml` — GitHub Actions macOS workflow to run `swift test` and package `NikListen-iOS-unsigned.ipa` for SideStore / AltStore / Sideloadly

## Local Development

### 1. Start the API server
```powershell
cd api
.\.venv\Scripts\python.exe app.py
```

### 2. Start the Web Player
```powershell
cd web
npm install
npm run dev
```

### 3. Build the Native iOS App (on macOS or via GitHub Actions)
```sh
cd ios/NikListenCore && swift test
cd .. && xcodegen generate
```
Push to GitHub with `.github/workflows/ios.yml` to build `NikListen-iOS-unsigned.ipa` automatically on `macos-15`.
