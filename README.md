# SlaVid

[![Licenca: GPL v2](https://img.shields.io/badge/Licenca-GPL_v2-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Tommy0412/slavid_app)](https://github.com/Tommy0412/slavid_app/releases/latest)
[![Preuzimanja](https://img.shields.io/github/downloads/Tommy0412/slavid_app/total)](https://github.com/Tommy0412/slavid_app/releases)
![Platforme](https://img.shields.io/badge/platforme-Android%20%7C%20Windows%20%7C%20Linux-lightgrey)

Slavid je aplikacija za Windows i Android Smart Tv i Smartphone uređaje za gledanje filmova i serija bez reklama.

## Kako radi

Logika aplikacije je jedan Node.js web server (`slavid_src`), spakiran pomoću esbuilda i umotan za svaku platformu:

| Platforma | Omotač |
|---|---|
| Android | Ugrađeni Node.js (`libnode.so`) koji pokreće spakirani server |
| Android TV | Isto kao Android, zaseban projekt (`android_tv`) |
| Windows / Linux | Electron (`electron`), build pomoću electron-buildera |

## Instalacija

Zadnju verziju preuzmi sa stranice [Releases](https://github.com/Tommy0412/slavid_app/releases/latest).

- **Android:** preuzmi APK koji odgovara tvom uređaju: `arm64-v8a` za većinu novijih mobitela, `armeabi-v7a` za starije 32-bitne, `x86_64` za emulatore i neke Chromebookove. Kad se zatraži, dopusti instalaciju aplikacija iz nepoznatih izvora.
- **Windows:** pokreni `.exe` instalacijski program.
- **Linux:** instaliraj `.deb` ili `.rpm` paket.

## Build iz izvornog koda

### Preduvjeti

- Node.js 22 i npm
- JDK 21 te Android SDK/NDK (za Android build)

### Web bundle

```bash
cd slavid_src
npm install
npm run build
```

`npm run build` spakira server u `dist/` i kopira ga u:

- `electron/dist/nodejs`
- `android/app/src/main/assets/nodejs-project`
- `android_tv/app/src/main/assets/nodejs-project`

Ciljne mape se prije kopiranja čiste i ne commitaju se u Git.

### Android

Napravi `android/keystore.properties` (isto i za `android_tv`). Datoteka je u `.gitignore`.

```properties
storeFile=C:/putanja/do/release.jks
storePassword=...
keyAlias=...
keyPassword=...
```

U `android/app/` stavi i `config.properties` (naziv aplikacije, package, verzija) te `google-services.json`.

```bash
cd android
./gradlew assembleRelease
```

### Electron

```bash
cd electron
npm install
npm run build:win     # Windows
npm run build:linux   # Linux
```

Rezultat se sprema u `electron/build/`.

## Licenca

Copyright (C) 2026 Tommy0412

Ovaj program je slobodan softver; možeš ga distribuirati i/ili mijenjati pod uvjetima [GNU opće javne licence](LICENSE) koju je objavila Free Software Foundation, verzija 2 licence.

Program se distribuira u nadi da će biti koristan, ali BEZ IKAKVOG JAMSTVA; čak i bez implicitnog jamstva TRŽIŠNE VRIJEDNOSTI ili PRIKLADNOSTI ZA ODREĐENU NAMJENU. Više pojedinosti potraži u GNU općoj javnoj licenci.
