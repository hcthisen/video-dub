import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildIvcFields,
  buildTtsWithTimestampsRequest
} from '../src/lib/elevenlabs.js';

test('buildTtsWithTimestampsRequest creates the expected endpoint and body', () => {
  const request = buildTtsWithTimestampsRequest({
    voiceId: 'voice 1',
    text: 'Hallo.',
    languageCode: 'de',
    voiceSettings: { speed: 1 }
  });

  assert.equal(request.url, 'https://api.elevenlabs.io/v1/text-to-speech/voice%201/with-timestamps?output_format=mp3_44100_128');
  assert.equal(request.body.model_id, 'eleven_multilingual_v2');
  assert.equal(request.body.language_code, 'de');
  assert.deepEqual(request.body.voice_settings, { speed: 1 });
});

test('buildIvcFields serializes labels and consent-neutral fields', () => {
  const fields = buildIvcFields({
    name: 'Run Voice',
    removeBackgroundNoise: true,
    labels: { run_id: 'abc' }
  });
  assert.equal(fields.name, 'Run Voice');
  assert.equal(fields.remove_background_noise, 'true');
  assert.equal(fields.labels, '{"run_id":"abc"}');
});
