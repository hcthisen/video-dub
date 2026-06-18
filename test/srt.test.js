import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatSrtTimestamp,
  parseSrt,
  parseSrtTimestamp,
  serializeSrt,
  transcriptTextToDraftSrtEntries,
  wordsToSrtEntries
} from '../src/lib/srt.js';

test('SRT timestamp roundtrip', () => {
  assert.equal(parseSrtTimestamp('01:02:03,456'), 3723.456);
  assert.equal(formatSrtTimestamp(3723.456), '01:02:03,456');
});

test('parse and serialize SRT entries', () => {
  const input = [
    '1',
    '00:00:00,000 --> 00:00:01,200',
    'Hallo.',
    '',
    '2',
    '00:00:01,200 --> 00:00:03,000',
    'Weiter geht es.',
    ''
  ].join('\n');
  const entries = parseSrt(input);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].startSec, 0);
  assert.equal(entries[1].text, 'Weiter geht es.');
  assert.equal(serializeSrt(entries), input);
});

test('wordsToSrtEntries groups words by punctuation', () => {
  const entries = wordsToSrtEntries([
    { type: 'word', text: 'Kom', start: 0, end: 0.2 },
    { type: 'word', text: 'her.', start: 0.25, end: 0.5 },
    { type: 'word', text: 'Dygtig.', start: 1, end: 1.4 }
  ]);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].text, 'Kom her.');
  assert.equal(entries[1].start, '00:00:01,000');
});

test('transcriptTextToDraftSrtEntries spreads sentences over duration', () => {
  const entries = transcriptTextToDraftSrtEntries('First sentence. Second sentence is longer.', 10);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].start, '00:00:00,000');
  assert.equal(entries[1].end, '00:00:10,000');
  assert.equal(entries[1].text, 'Second sentence is longer.');
});
