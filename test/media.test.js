import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAtempoFilterChain,
  buildExtractAudioArgs,
  buildFitAudioArgs,
  buildMixFilter,
  buildProbeDurationArgs,
  buildReplaceAudioArgs
} from '../src/lib/media.js';

test('buildExtractAudioArgs extracts mono wav audio', () => {
  assert.deepEqual(buildExtractAudioArgs('in.mp4', 'out.wav'), [
    '-y', '-i', 'in.mp4', '-vn', '-ac', '1', '-ar', '44100', '-acodec', 'pcm_s16le', 'out.wav'
  ]);
});

test('buildAtempoFilterChain handles tempos outside single-filter bounds', () => {
  assert.equal(buildAtempoFilterChain(1.1), 'atempo=1.1');
  assert.equal(buildAtempoFilterChain(4), 'atempo=2,atempo=2');
  assert.equal(buildAtempoFilterChain(0.25), 'atempo=0.5,atempo=0.5');
});

test('buildFitAudioArgs includes atempo only when needed', () => {
  assert.deepEqual(buildFitAudioArgs({ inputPath: 'a.mp3', outputPath: 'b.wav', tempo: 1 }), [
    '-y', '-i', 'a.mp3', '-acodec', 'pcm_s16le', '-ar', '44100', 'b.wav'
  ]);
  assert.equal(buildFitAudioArgs({ inputPath: 'a.mp3', outputPath: 'b.wav', tempo: 1.1 }).includes('-af'), true);
});

test('buildMixFilter delays and mixes all TTS inputs', () => {
  const filter = buildMixFilter({ segmentCount: 2, backgroundVolume: 0.8, delaysMs: [100, 250] });
  assert.equal(filter, '[0:a]volume=0.8[bg];[1:a]adelay=100|100[tts0];[2:a]adelay=250|250[tts1];[bg][tts0][tts1]amix=inputs=3:duration=first:dropout_transition=0[mix]');
});

test('buildReplaceAudioArgs maps video and new audio', () => {
  assert.deepEqual(buildReplaceAudioArgs({ videoPath: 'v.mp4', audioPath: 'a.wav', outputPath: 'o.mp4' }), [
    '-y', '-i', 'v.mp4', '-i', 'a.wav', '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-shortest', 'o.mp4'
  ]);
});

test('buildProbeDurationArgs reads media duration', () => {
  assert.deepEqual(buildProbeDurationArgs('a.wav'), [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', 'a.wav'
  ]);
});
