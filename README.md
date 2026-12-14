# CYBER RUNNER

Game ritme 3D bergaya Guitar Hero yang dibangun dengan **Three.js** + **Vite**.
Empat jalur, empat tombol, dan chart yang dibuat otomatis dari pukulan drum
lagu yang sedang diputar.

![Three.js](https://img.shields.io/badge/three.js-r187-black)
![Vite](https://img.shields.io/badge/vite-8.x-646CFF)

---

## Cara Menjalankan

```bash
npm install
npm run dev
```

Buka alamat yang muncul di terminal (biasanya `http://localhost:5173`).

Build produksi:

```bash
npm run build     # hasil di folder dist/
npm run preview   # cek hasil build
```

---

## Cara Bermain

1. Pilih lagu di dropdown layar judul.
2. Klik **START GAME** — akan muncul hitung mundur **3 - 2 - 1 - GO**.
3. Tekan tombol jalur saat kotak mencapai garis hit.

| Jalur | Tombol (preset 1234) | Tombol (preset DFJK) |
|:---:|:---:|:---:|
| 1 | `1` | `D` |
| 2 | `2` | `F` |
| 3 | `3` | `J` |
| 4 | `4` | `K` |

**Gamepad:** didukung lewat Gamepad API — D-Pad (kiri/bawah/atas/kanan),
trigger/shoulder (`L2 L1 R1 R2`), atau tombol wajah (`X Y A B`). Tombol
**Start** untuk jeda.

**Jeda:** `Esc` atau `P` (juga otomatis saat tab kehilangan fokus).
Dari menu jeda tersedia **RESUME**, **RESTART**, dan **MAIN MENU**.

### Penilaian

| Grade | Toleransi | Skor dasar |
|---|---|---|
| **PERFECT** | ≤ 55 ms | 150 |
| **GOOD** | ≤ 110 ms | 100 |
| **OK** | ≤ 200 ms | 50 |
| **BAD** | tekan tanpa note di dekat garis | 0 (combo putus) |
| **MISS** | note lewat garis tanpa ditekan | 0 (combo putus) |

Combo menambah pengali skor. **10 MISS** mengakhiri permainan.

---

## Fitur

- **Chart drum hybrid (HPSS + Spectral Flux).** Lagu bawaan memakai chart
  drum presisi yang sudah diproses sebelumnya (`public/charts/*.json` hasil
  pemisahan *Harmonic-Percussive* / HPSS untuk memisahkan pukulan `kick`,
  `snare`, `crash` simbal, dan `hat` dari gitar/piano/vokal). Untuk lagu yang
  diunggah sendiri, pipeline HPSS + multi-band spectral flux yang sama berjalan
  otomatis di browser — mempertahankan waktu pukulan drum asli tanpa tertarik
  paksa ke grid BPM global. (Catatan ide pengembangan tersimpan di
  [BEAT_CONCEPT.txt](BEAT_CONCEPT.txt) dan [POLISH_IDEAS.txt](POLISH_IDEAS.txt).)
- **Pemetaan 4 jalur berbasis drum (Opsi B-2) & visual spesial Crash.**
  Jalur tidak lagi acak: `kick` mengisi sisi kiri (1–2), `snare` di sisi kanan
  (3–4), `hat` mengalir dengan balok lebih ringkas, dan simbal `crash` muncul
  sebagai balok emas bercahaya dengan halo ring serta shimmer SFX singkat (di
  mode **HARD**, `crash` muncul berpasangan sebagai **chord 2 tombol**
  Kick + Crash). Pola jalur bersifat deterministik per lagu.
- **Sinkronisasi berbasis audio clock.** Posisi note dan penilaian timing
  dihitung dari `currentTime` elemen audio, sehingga tidak pernah melenceng.
- **Bloom neon** (EffectComposer + UnrealBloomPass) dengan exposure rendah agar
  warna tetap natural dan tidak menjadi putih menyilaukan.
- **Pustaka lagu**: daftar lagu dari `CONFIG.songs`, preview 15 detik, serta
  unggah MP3 sendiri (maks 30 MB, hanya untuk sesi berjalan).
- **Pause** dengan nilai tetap sinkron: musik berhenti, chart berhenti, grid
  dibekukan, lalu menyambung tepat di posisi semula.
- **Hit SFX sintetis.** Suara woodblock/rimshot dari Web Audio (dua sine
  detuned + tick noise pendek, pitch per grade, dentuman rendah saat miss).
  Tidak butuh file audio tambahan; `AudioContext` di-unlock pada gesture
  pertama (penting untuk iOS).
- **Kalibrasi latency interaktif.** Tombol **CALIBRATE** membuka wizard
  tap-to-beat (120 BPM, 16 ketukan, 2 ketukan warmup dibuang). Rata-rata offset
  dihitung otomatis dan diterapkan ke timing window — penting untuk headphone
  Bluetooth.
- **Volume terpisah** untuk SFX dan musik.
- **Preset keybind** `1 2 3 4` atau `D F J K`, plus dukungan **gamepad**.
- **HUD informatif & Result Screen lengkap.** Saat bermain tersedia progress
  bar lagu, waktu berjalan, live Accuracy %, multiplier badge (`MAX 2.0x`),
  popup `EARLY`/`LATE`/`ON BEAT`, dan *Danger Vignette* saat mendekati 10 miss.
  Layar akhir membedakan **TRACK CLEARED** (lagu tamat) vs **SIGNAL LOST**
  (gagal), menampilkan grade (`S+` s/d `D`), badge `FULL COMBO`/`ALL PERFECT`,
  breakdown `PERF · GOOD · OK · BAD · MISS`, rata-rata timing, serta menyimpan
  pengaturan & rekor terbaik (`score`, `combo`, `grade`, `accuracy`) di
  `localStorage` (yang juga tampil langsung di menu pilih lagu). Mode fallback
  beat-grid tetap menghasilkan note jika dekode audio gagal.
- **Mobile-friendly**: `100dvh` + safe-area (notch/home bar), zona sentuh
  responsif (`--touch-zone-h`) dengan feedback visual (`active`/`hit`/`ok`/`miss`
  + ripple multi-touch), tombol pause anti-tumpang-tindih, auto-pause saat layar
  diputar ke portrait, unlock Web Audio pada sentuhan pertama (iOS), layout
  kompak untuk layar landscape pendek (`max-height: 500px`), serta layar pause,
  game-over, dan modal yang aman di-scroll (`safe center`).

---

## Tingkat Kesulitan

Dipilih di pengaturan sebelum mulai (tersimpan otomatis). Keduanya memakai
hasil deteksi HPSS yang sama (`kick`, `snare`, `crash`, `hat`), lalu disaring
berbeda lewat `filterEventsForDifficulty`:

| | **EASY** | **HARD** |
|---|---|---|
| Instrumen drum | `kick`, `snare`, `crash` (`hat` dimatikan) | `kick`, `snare`, `crash`, `hat` |
| Jarak minimum antar note | 280 ms, dan minimal 0.65 ketukan | 140 ms, dan minimal 0.22 ketukan |
| Ambang kekuatan (`minStrength`) | 0.42 (`crash` tetap 0.30) | 0.32 (`crash` tetap 0.30) |
| Posisi waktu note | waktu pukulan drum asli (tanpa snap grid global) | waktu pukulan drum asli (tanpa snap grid global) |
| Kepadatan aktual (lagu bawaan) | ~60–110 note/menit | ~155–210 note/menit |
| Simbal `crash` | 1 balok emas aksen spesial | chord 2 tombol (Kick + Crash) |
| Rasa | santai, fokus ketukan inti & simbal pembuka | padat, mengikuti pukulan drum & hi-hat tanpa spam |

`filterEventsForDifficulty` memakai **strength-first NMS** (memilih pukulan
terkuat lebih dulu dalam jendela `minGap`) sehingga transient lemah tidak pernah
memblokir ketukan drum asli, simbal **crash** pembuka diprioritaskan, dan waktu
note tetap mengikuti posisi drum asli tanpa ditarik paksa ke satu grid BPM
global.

---

## Struktur Project

```
cyber-runner/
├── BEAT_CONCEPT.txt      # Catatan visi beat & opsi pemetaan jalur (B-1 vs B-2)
├── POLISH_IDEAS.txt      # Catatan ide polish HUD, Result Screen & Game Feel
├── index.html            # Overlay DOM (HUD, menu, pause, countdown)
├── vite.config.js        # Base path Pages + split chunk three.js
├── public/
│   ├── charts/           # Precomputed drum chart JSON lagu bawaan
│   ├── favicon.svg
│   └── songs/            # File MP3 lagu (+ README.txt petunjuk)
├── src/
│   ├── main.js           # Entry: wiring, game loop, event DOM
│   ├── config.js         # CONFIG, COLORS, MODIFIERS
│   ├── storage.js        # localStorage, high score, settings
│   ├── style.css         # Tampilan overlay neon
│   ├── touch.js          # Zona sentuh mobile
│   ├── device.js         # Deteksi mobile/iOS/Android
│   ├── audio/
│   │   ├── audioEngine.js    # Elemen audio + jam offset
│   │   ├── sfx.js            # SFX sintesis Web Audio
│   │   ├── id3.js            # Parser tag MP3
│   │   └── calibration.js    # LatencyCalibrator
│   ├── chart/
│   │   ├── drumAnalyzer.js   # STFT + HPSS + multi-band spectral flux + tempo
│   │   └── beatDetector.js   # Loader chart hybrid (precomputed + live HPSS), cache
│   ├── render/
│   │   ├── scene.js          # Renderer, camera, bloom, resize
│   │   ├── road.js           # Grid, rail, beam, garis hit
│   │   ├── playerMesh.js     # Paddle, pulse, flash
│   │   └── obstacles.js      # Spawn note, gerak, judge, miss
│   ├── game/
│   │   ├── laneMapper.js     # Pemetaan drum -> 4 jalur deterministik (Opsi B-2)
│   │   ├── rhythmEngine.js   # Penjadwal note
│   │   ├── runStats.js       # Kalkulasi akurasi, grade, badge & bias timing
│   │   ├── gameState.js      # Skor, combo, pause, game over
│   │   └── input.js          # Keyboard + gamepad
│   └── ui/
│       ├── dom.js            # Handle DOM, HUD, countdown
│       ├── songLibrary.js    # Katalog, preview, upload
│       ├── settingsModal.js  # Modifier/setting UI
│       └── calibrationModal.js
├── scripts/
│   ├── generate-charts.mjs   # Generator offline chart JSON (public/charts/*.json)
│   ├── diagnose-mp3.mjs      # Diagnostik chart dari file MP3 langsung (Node)
│   └── analyze-chart.mjs     # Diagnostik chart dari file WAV (Node)
└── test/                     # Vitest (judgment, config, storage, tempo, quantize, kalibrasi, rhythmEngine, drumAnalyzer, laneMapper, audioEngine, runStats)
```

### Menambah Lagu

1. Taruh file MP3 di `public/songs/`.
2. Tambahkan entri di `CONFIG.songs` pada `src/config.js`:

```js
{
  id: 'id-unik',
  title: 'Judul',
  artist: 'Artis',
  url: '/cyber-runner/songs/nama-file.mp3',
  chartUrl: '/cyber-runner/charts/id-unik.json', // opsional (precomputed chart)
},
```

3. *(Opsional tapi disarankan untuk loading instan)* Daftarkan mapping file MP3
   di `scripts/generate-charts.mjs`, lalu jalankan `npm run generate-charts`
   untuk membuat `public/charts/id-unik.json`. Jika `chartUrl` tidak diisi atau
   gagal dimuat, game otomatis menganalisis lagu langsung di browser memakai
   pipeline HPSS.

> **Penting:** nama file di `url` harus **persis** sama dengan nama file di
> disk — termasuk spasi dan apostrof. Gunakan apostrof ASCII (`'`), bukan
> apostrof Unicode (`’`), karena URL yang tidak cocok akan membuat server
> mengembalikan halaman HTML dan lagu gagal dimuat. Spasi dan karakter khusus
> harus di-encode (`%20`, `%27`).
>
> Lagu diurutkan otomatis berdasarkan `title` (A-Z).

---

## Skrip

```bash
npm run dev              # dev server
npm run build            # build produksi
npm run preview          # cek hasil build
npm run test             # jalankan Vitest
npm run lint             # ESLint
npm run format           # Prettier
npm run generate-charts  # regenerate public/charts/*.json dari MP3 bawaan
```

### Debug chart

`scripts/diagnose-mp3.mjs` menjalankan pipeline **HPSS + multi-band spectral flux**
(`src/chart/drumAnalyzer.js`) di Node terhadap **file MP3 langsung** (dekode
murni JS via `mpg123-decoder`), tanpa ffmpeg. Output: tempo terdeteksi (BPM,
beat interval, offset), jumlah event mentah (`kick`, `snare`, `crash`, `hat`),
kepadatan chart setelah filter (`easy`/`hard`), timestamp note pertama, serta
daftar 20 note awal lengkap dengan jenis drum dan kekuatannya.

```bash
node scripts/diagnose-mp3.mjs "public/songs/lagu.mp3" easy   # atau: hard
```

Skrip lama `scripts/analyze-chart.mjs` (pipeline biquad/quantize terdahulu) tetap
disimpan untuk file **WAV 16-bit mono** (konversi dulu dengan ffmpeg):

```bash
ffmpeg -i lagu.mp3 -ac 1 -ar 44100 lagu.wav
node scripts/analyze-chart.mjs lagu.wav easy   # atau: hard
```

---

## Teknologi

- [Three.js](https://threejs.org/) — render 3D, EffectComposer, UnrealBloomPass
- [Vite](https://vite.dev/) — dev server & bundler
- Web Audio API (`OfflineAudioContext`, `AudioContext`) — decode, analisis audio, SFX
- Gamepad API — dukungan stik
- [Vitest](https://vitest.dev/) — unit test
- ESLint + Prettier — lint & format

---

## Catatan Hak Cipta

File MP3 di `public/songs/` adalah karya berhak cipta milik artis dan label
masing-masing. File tersebut disertakan hanya untuk keperluan pengembangan dan
pembelajaran pribadi. Jika kamu menyalin atau menyebarluaskan project ini,
hapus folder `public/songs/` dan gunakan lagu milikmu sendiri.
