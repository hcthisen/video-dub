# Agent Video Dub

Agent-assisted video dubbing pipeline using OpenAI for transcription and ElevenLabs for voice cloning, TTS, and forced alignment. The CLI creates transcription, TTS, alignment, timing, and media artifacts. A human or AI agent performs translation, timing repair, and final QA by editing files in each run folder.

`Vild Med Poter/` is reference material only. The root project is the new implementation.

## Requirements

- Node.js 20 or newer
- FFmpeg and FFprobe available on `PATH`, or configured with `FFMPEG_PATH` and `FFPROBE_PATH`
- Demucs available on `PATH` for background preservation
- OpenAI API key and ElevenLabs API key in `.env` or your shell environment

Copy the example environment file and set your key:

```bash
cp .env.example .env
```

Do not commit `.env`, run folders, generated media, or voice samples.

## Quickstart

```bash
npm run init-run -- --video ./input/source.mp4 --source en --target de
npm run transcribe -- --run <run-id>
```

Then edit:

- `runs/<run-id>/agent/translation-plan.json`
- `runs/<run-id>/agent/target-script.srt`

Render and measure:

```bash
npm run render-tts -- --run <run-id> --voice <elevenlabs-voice-id>
npm run measure -- --run <run-id>
```

Repair `agent/target-script.srt` based on `render/timing-report.json`, then rerun render and measure until acceptable. Assemble the final video:

```bash
npm run assemble -- --run <run-id>
```

The run-local final file is written to `runs/<run-id>/output/dubbed.mp4`. A published copy is also written to `output/<original-name>-<target-iso>.mp4`, for example `output/03 - AIOS - From Chaos to Structure-de.mp4`.

## Commands

- `npm run init-run -- --video <path-or-url> --source en --target de`
  Creates `runs/<run-id>/`, copies a local source video when applicable, writes the run manifest, and creates agent-editable templates. If `--video` is omitted and exactly one video exists in `input/`, that video is used.

- `npm run transcribe -- --run <run-id>`
  Extracts source audio with FFmpeg, sends it to OpenAI `gpt-4o-transcribe`, and writes `source/transcript.openai.json` plus `source/source.srt`.

- `npm run clone-voice -- --run <run-id> --samples <dir> --consent true`
  Creates an ElevenLabs Instant Voice Clone from local sample files and stores the returned `voice_id` in `manifest.json`.

- `npm run render-tts -- --run <run-id> [--voice <voice-id>]`
  Reads `agent/target-script.srt`, renders each segment with ElevenLabs TTS with timestamps, fits each segment within configured tempo clamps, and writes `render/tts/segments.json`.

- `npm run measure -- --run <run-id>`
  Sends fitted segment audio to ElevenLabs forced alignment and writes `render/alignment.json` and `render/timing-report.json`.

- `npm run assemble -- --run <run-id>`
  Separates background audio with Demucs, mixes fitted TTS segments onto the background, and replaces the original video audio.

## Configuration

Defaults are built in. To customize, copy `dub.config.example.json` to `dub.config.json`.

Key settings:

- `languages.source` and `languages.target`: default `en -> de`
- `openai.transcriptionModel`: default `gpt-4o-transcribe`
- `elevenlabs.ttsModel`: default `eleven_multilingual_v2`
- `media.minTempo` and `media.maxTempo`: local FFmpeg fitting clamp
- `media.backgroundVolume`: background bed volume when mixing
- `voiceCloning.consentConfirmed`: explicit IVC consent flag for non-interactive use

## Agent Loop

This project intentionally does not automate translation or QA with a deterministic script. The CLI produces evidence. The agent decides:

- How to translate meaning into spoken target-language dubbing
- Which glossary terms are mandatory or unsuitable for speech
- Which lines should be shortened, expanded, merged in meaning, or rewritten
- Whether timing, gesture sync, and listening quality are acceptable

See `AGENTS.md` and `docs/artifact-contract.md` for the operating contract.

## Input and Output Folders

Put source videos in `input/`. Media files in `input/` and generated files in `output/` are gitignored so large files do not end up in GitHub. The folders are kept with `.gitkeep`.

## Tests

```bash
npm test
```

Unit tests do not call ElevenLabs. Integration tests should be added as gated tests and run only when `ELEVENLABS_API_KEY` and explicit fixture variables are provided.
