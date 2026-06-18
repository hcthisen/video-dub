# Artifact Contract

Each run lives under `runs/<run-id>/`. Scripts may read and write render artifacts. Agents edit only files under `agent/` unless a task explicitly requires code changes.

## `manifest.json`

```json
{
  "schema_version": 1,
  "pipeline": "agent-elevenlabs-v1",
  "run_id": "20260618T210000Z-abc123",
  "languages": { "source": "da", "target": "de" },
  "source_video": {
    "input": "./input/source.mp4",
    "local_path": "source/source-video.mp4"
  },
  "voice": {
    "voice_id": "elevenlabs-voice-id",
    "source": "elevenlabs_ivc",
    "created_at": "2026-06-18T21:00:00.000Z"
  },
  "artifacts": {
    "source_audio": "source/source-audio.wav",
    "source_transcript_json": "source/transcript.openai.json",
    "source_srt": "source/source.srt",
    "target_srt": "agent/target-script.srt",
    "tts_segments": "render/tts/segments.json",
    "forced_alignment": "render/alignment.json",
    "timing_report": "render/timing-report.json",
    "dubbed_video": "output/dubbed.mp4",
    "published_video": "output/source-de.mp4"
  }
}
```

## `agent/translation-plan.json`

Agent-authored planning file. Use it for glossary terms, style decisions, unresolved questions, and timing strategy.

```json
{
  "status": "draft",
  "source_language": "da",
  "target_language": "de",
  "glossary": [
    {
      "source": "Gå pænt",
      "target": "lauf schön",
      "required": true,
      "notes": "Use as a spoken cue, not as a technical noun."
    }
  ],
  "style_notes": ["Natural trainer speech, not written subtitles."],
  "timing_notes": ["Short commands must land with visible gestures."],
  "decisions": []
}
```

## `agent/target-script.srt`

The target-language spoken dub script. Keep indexes and timestamps aligned to source evidence unless video review justifies a change.

```srt
1
00:00:00,000 --> 00:00:02,000
Komm mal her.
```

## `render/tts/segments.json`

Produced by `render-tts`.

```json
{
  "voiceId": "elevenlabs-voice-id",
  "segments": [
    {
      "index": 1,
      "start": "00:00:00,000",
      "end": "00:00:02,000",
      "text": "Komm mal her.",
      "rawPath": "render/tts/0001.mp3",
      "fittedPath": "render/tts/0001.wav",
      "targetDurationMs": 2000,
      "actualDurationMs": 1350,
      "requestedTempo": 0.675,
      "appliedTempo": 0.92,
      "clamped": true,
      "overflowMs": 0
    }
  ]
}
```

## `render/timing-report.json`

Produced by `measure`. Agents use this file to decide the next repair.

```json
{
  "passReady": false,
  "summary": {
    "segmentCount": 12,
    "issueCount": 2,
    "blockingIssueCount": 1,
    "maxOverflowMs": 840
  },
  "issues": [
    {
      "severity": "error",
      "code": "overflow",
      "index": 4,
      "overflowMs": 840,
      "message": "Segment 4 exceeds its target window by 840ms."
    }
  ]
}
```

## `agent/qa-notes.md`

Final QA record. It should state whether the dub is accepted and list remaining known compromises.
