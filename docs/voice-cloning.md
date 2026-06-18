# Voice Cloning

This project uses ElevenLabs Instant Voice Clone through `POST /v1/voices/add`.

## Consent

Only clone voices with explicit permission from the voice owner. The CLI enforces this by requiring either:

```bash
npm run clone-voice -- --run <run-id> --samples <dir> --consent true
```

or:

```json
{
  "voiceCloning": {
    "consentConfirmed": true
  }
}
```

in `dub.config.json`.

## Samples

Use clear recordings with a single speaker and minimal background noise. ElevenLabs recommends roughly 1-2 minutes of clean audio, and more than about 3 minutes is not useful for Instant Voice Clone.

Keep samples outside git. `voices/**/samples/` is ignored by default.

## Reuse

After cloning, the returned `voice_id` is stored in `runs/<run-id>/manifest.json`. You can reuse that ID in future runs:

```bash
npm run render-tts -- --run <run-id> --voice <voice-id>
```

or set `ELEVENLABS_VOICE_ID` in your local environment.

## Cleanup

Voice deletion is not automated by this project. Manage cloned voices in ElevenLabs if a temporary clone should be removed after a job.

## Failure Handling

If IVC fails:

- Keep the run artifacts.
- Verify the API key has voice creation access.
- Check sample file types and audio clarity.
- Reduce noisy or overlapping sample material.
- Do not upload additional samples without confirming consent still applies.
