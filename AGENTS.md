# Repository Guidelines for AI Agents

This repository contains an agent-assisted video dubbing workflow. The root project is the implementation target. `Vild Med Poter/` is reference material only.

## Hard Rules

- Never read, print, summarize, or log `.env` or any local secret file.
- OpenAI is allowed only for speech-to-text transcription with `gpt-4o-transcribe`. ElevenLabs is allowed for IVC, TTS, and forced alignment. Do not add other LLM/API providers.
- Keep `Vild Med Poter/` read-only and reference-only. Do not import it, modify it, or make the root project depend on it.
- Keep generated videos, voice samples, run artifacts, and temporary files out of git.
- Treat scripts as evidence and rendering tools. Translation, glossary choices, timing repair, and final QA are agent-authored artifact edits.

## Agent Workflow

1. Put source videos in `input/`. If there is exactly one video there, `init-run` can omit `--video`.
2. Create a run with `npm run init-run -- --video <path-or-url> --source en --target de`.
3. Generate source evidence with `npm run transcribe -- --run <run-id>`.
4. Review `source/source.srt`, the video, and any user-provided glossary or brand guidance.
5. Edit `agent/translation-plan.json` and `agent/target-script.srt`.
6. Render target speech with `npm run render-tts -- --run <run-id>`.
7. Measure the render with `npm run measure -- --run <run-id>`.
8. Use `render/timing-report.json`, listening review, and visual review to repair `agent/target-script.srt`.
9. Repeat render/measure until the timing report and human listening review are acceptable.
10. Assemble with `npm run assemble -- --run <run-id>`.
11. Confirm the published file in `output/<original-name>-<target-iso>.mp4` and record final status in `agent/qa-notes.md`.

## Editing Expectations

- Prefer small, explicit artifact edits over changing CLI behavior.
- Preserve source timestamps unless there is clear video evidence that the source transcript boundaries are wrong.
- Target lines should be natural spoken dubbing, not literal subtitles.
- For visible commands or praise, keep wording short enough to land with the action.
- For narration, avoid underfilled windows that create unnatural silence unless the original video has a real pause.

## Validation

- Run `npm test` after code changes.
- Do not run paid ElevenLabs integration steps unless the user explicitly requests them or provides a dedicated test fixture.
- If an API call fails, keep the failed run artifacts and report the failed step without exposing secrets.
