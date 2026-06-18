import test from 'node:test';
import assert from 'node:assert/strict';

import { buildOpenAiTranscriptionFields } from '../src/lib/openai.js';

test('buildOpenAiTranscriptionFields uses gpt-4o-transcribe defaults', () => {
  assert.deepEqual(buildOpenAiTranscriptionFields({ language: 'en' }), {
    model: 'gpt-4o-transcribe',
    response_format: 'json',
    language: 'en'
  });
});

test('buildOpenAiTranscriptionFields includes prompt only when provided', () => {
  assert.deepEqual(buildOpenAiTranscriptionFields({
    model: 'gpt-4o-transcribe',
    language: 'ko',
    responseFormat: 'json',
    prompt: 'Dog-training terms: heel, crate.'
  }), {
    model: 'gpt-4o-transcribe',
    response_format: 'json',
    language: 'ko',
    prompt: 'Dog-training terms: heel, crate.'
  });
});
