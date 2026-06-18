import test from 'node:test';
import assert from 'node:assert/strict';

import { createManifest, validateManifest } from '../src/lib/manifest.js';

test('createManifest produces a valid run manifest', () => {
  const manifest = createManifest({
    runId: 'run-1',
    videoInput: './input/video.mp4',
    sourceLanguage: 'da',
    targetLanguage: 'de'
  });

  assert.deepEqual(validateManifest(manifest), { valid: true, errors: [] });
  assert.equal(manifest.artifacts.target_srt, 'agent/target-script.srt');
});

test('validateManifest rejects missing required fields', () => {
  const validation = validateManifest({ schema_version: 1, pipeline: 'agent-elevenlabs-v1' });
  assert.equal(validation.valid, false);
  assert.equal(validation.errors.includes('run_id is required'), true);
});
