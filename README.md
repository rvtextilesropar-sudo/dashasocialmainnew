# Dashamarg Astrology Content Factory

**Website:** https://dashamarg.com  
**Runtime AI Policy:** Zero LLM API calls, zero AI-generated predictions. All astronomical calculations, Vedic interpretations, scripts, creatives, and videos are generated deterministically.

---

## Environment Inspection & Architecture Decision

During inspection of the Google AI Studio Node.js 22 container:
- **Available in container:** Node.js v22, npm, FFmpeg 4.4.2 + `ffprobe`, Noto Sans Devanagari fonts (`NotoSansDevanagari-Regular.ttf`, `NotoSerifDevanagari-Regular.ttf`), Python 3.11 (without `pip`), and local writable filesystem.
- **Not installed in container:** PostgreSQL server, Redis daemon, Docker engine, or Python `pip`/`pyswisseph`.
- **Architecture implemented:** A modular full-stack TypeScript application running Express (`server.ts`) + React 19 / Vite on port `3000`, backed by SQLite WAL (`better-sqlite3`), analytical ephemeris (`astronomy-engine` VSOP87/ELP2000 + Lahiri Chitrapaksha Ayanamsa), `sharp` SVG→PNG rendering, FFmpeg H.264/AAC MP4 video synthesis + `ffprobe` validation, and `jszip` daily packaging.

---

## Modular Backend Engines (`src/server/engines/`)

- `ephemeris_engine.ts` — Lahiri Chitrapaksha Ayanamsa, 9-planet sidereal/tropical positions, retrograde speed detection, True vs. Mean Rahu/Ketu lunar nodes.
- `panchang_engine.ts` — Local coordinate Sunrise/Sunset/Moonrise/Moonset, Tithi, Nakshatra + Pada, Yoga, exact 60 half-tithi Karana mapping (7 repeating + 4 fixed), numerical root-finding (`~1s` precision) for exact transition timestamps, sunrise-derived Rahu Kaal / Yamaganda / Gulika / Abhijit Muhurat, and 24 Planetary Horas.
- `dignity_engine.ts` & `house_engine.ts` & `transit_engine.ts` — Whole-sign Gochara houses, planetary dignity, combustion orbs, special Vedic aspects (Mars 4/7/8, Jupiter 5/7/9, Saturn 3/7/10), rule-traced 1–100 scoring, Hora-derived lucky windows avoiding Rahu Kaal, and generalized Moon-sign disclaimers.
- `numerology_engine.ts` — Universal Day Number, distinct Mulank (birth day reduction) vs. Bhagyank (full DOB reduction), and 9×9 Vedic planetary compatibility matrix.
- `shuffler_engine.ts` & `uniqueness_engine.ts` — SHA-256 seeded Mulberry32 PRNG, phrase cooldown tracking, normalized SHA-256 hash matching, token 3-gram Jaccard similarity warnings, and atomic SQLite transactions.
- `interpretation_engine.ts`, `caption_engine.ts`, `article_engine.ts` — 3-stage deterministic Hindi/English script assembly, SRT subtitles, distinct 5-platform captions (Instagram, YouTube, Facebook, X, LinkedIn), and structured SEO articles.
- `voice_engine.ts`, `image_engine.ts`, `video_engine.ts`, `export_engine.ts` — Honest TTS capability detection (`piper`, `espeak-ng`, `edge-tts`, FFmpeg harmonic audio bed, manual WAV/MP3 upload), programmatic PNG posters/thumbnails, H.264/AAC MP4 rendering + `ffprobe` validation, and validated `Dashamarg_Daily_YYYY-MM-DD.zip` exports.

---

## Commands

```bash
# Install dependencies
npm install

# Provision an initial administrator via CLI (or use the first-run studio setup screen)
npx tsx scripts/create-admin.ts --email admin@dashamarg.com --password "YourStrongPassword" --name "Studio Admin"

# Run automated astronomy, uniqueness, image, and FFmpeg video tests
npm test

# Type-check and build production bundle
npm run lint
npm run build

# Start server on port 3000
npm start
```

---

## Known Limitations (Honest Reporting)

1. **Swiss Ephemeris `.se1` vs. `astronomy-engine`:** Because `pip` and C build tools for `pyswisseph` are absent in this container, planetary coordinates use `astronomy-engine` (VSOP87/ELP2000 analytical series) paired with IAU/Chitrapaksha Lahiri precession and nutation. This is explicitly reported in `calculationBackend` on every Panchang record.
2. **Offline Hindi Speech Synthesis:** Neither `piper` nor `espeak-ng` is pre-installed in the container; Voice Studio honestly reports provider availability, supports manual studio WAV/MP3 uploads, and generates a real FFmpeg harmonic audio bed when speech binaries are absent.
3. **Database Engine:** SQLite WAL (`better-sqlite3`) is used for immediate single-node persistence inside the container; for high-concurrency multi-worker production clusters, migrate the repository layer to PostgreSQL + Redis/Celery.
