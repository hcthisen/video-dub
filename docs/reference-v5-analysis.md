# Reference V5 Analysis

The `Vild Med Poter` reference app contains the newest V5 dubbing process. It is useful as process research, not as code to import.

## What V5 Does Well

- Uses source speech timestamps as the timing authority.
- Builds rhythm windows that distinguish narration from short action-sensitive cues.
- Treats commands and praise as anchors that must land close to visible gestures.
- Measures TTS output instead of trusting text length alone.
- Uses repair loops when measured speech is too long, too short, or shifted.
- Preserves original background audio by separating vocals from the source audio and mixing generated speech back over the background bed.
- Writes debug artifacts that make failures inspectable.

## What Is Not Copied

- Express routes, callbacks, S3 upload, basic auth, and web UI.
- OpenAI translation, proofreading, glossary extraction, and repair calls. Root uses OpenAI only for `gpt-4o-transcribe`.
- Deterministic approval of translation quality.
- App-specific environment variables and deployment logic.

## Root Project Adaptation

The new root pipeline keeps the useful media and QA architecture but moves language decisions to the agent:

- OpenAI `gpt-4o-transcribe` creates source text evidence.
- The agent writes and repairs `agent/target-script.srt`.
- ElevenLabs TTS with timestamps renders the target speech.
- ElevenLabs forced alignment and local timing reports provide measurement evidence.
- Demucs and FFmpeg preserve the background and assemble the final video.

The result is a CLI/workspace workflow that can be inspected, repaired, and rerun without depending on any LLM API.
