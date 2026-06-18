#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, parseBoolean, requireArg } from './lib/args.js';
import { loadConfig } from './lib/config.js';
import { copyOrDownload, ensureDir, inferExtension, pathExists, readJson, writeJson } from './lib/fs-utils.js';
import {
  createManifest,
  createRunId,
  markStep,
  readManifest,
  resolveRunDir,
  writeManifest
} from './lib/manifest.js';
import {
  createInstantVoiceClone,
  forcedAlignment,
  ttsWithTimestamps
} from './lib/elevenlabs.js';
import { transcribeAudioOpenAi } from './lib/openai.js';
import { parseSrt, serializeSrt, transcriptTextToDraftSrtEntries } from './lib/srt.js';
import {
  extractAudio,
  fitAudio,
  mixAudio,
  probeDurationSec,
  replaceVideoAudio,
  separateBackgroundWithDemucs,
  writeBase64Audio
} from './lib/media.js';
import { buildTimingReport, calculateTempoPlan, getTtsAlignmentDurationMs } from './lib/timing.js';

const cwd = process.cwd();

const rel = (runDir, filePath) => path.relative(runDir, filePath).replace(/\\/g, '/');

const getRun = async (args) => {
  const runId = requireArg(args, 'run');
  const runDir = resolveRunDir(cwd, runId);
  return { runId, runDir, manifest: await readManifest(runDir) };
};

const mediaExtensions = new Set(['.mp4', '.mov', '.mkv', '.webm']);

const findInputVideo = async () => {
  const inputDir = path.join(cwd, 'input');
  await ensureDir(inputDir);
  const entries = await fs.readdir(inputDir, { withFileTypes: true });
  const videos = entries
    .filter((entry) => entry.isFile() && mediaExtensions.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => path.join(inputDir, entry.name));

  if (videos.length === 1) {
    return videos[0];
  }
  if (videos.length === 0) {
    throw new Error('Missing --video and no video files were found in input/.');
  }
  throw new Error(`Missing --video and multiple videos were found in input/: ${videos.map((video) => path.basename(video)).join(', ')}`);
};

const buildPublishedOutputPath = async ({ manifest, targetLanguage }) => {
  await ensureDir(path.join(cwd, 'output'));
  let sourceName;
  try {
    sourceName = path.basename(new URL(manifest.source_video.input).pathname);
  } catch {
    sourceName = path.basename(manifest.source_video.input);
  }
  const baseName = path.basename(sourceName, path.extname(sourceName)) || manifest.run_id;
  return path.join(cwd, 'output', `${baseName}-${targetLanguage}.mp4`);
};

const ensureSourceVideo = async (runDir, manifest) => {
  if (manifest.source_video.local_path) {
    const existing = path.join(runDir, manifest.source_video.local_path);
    if (await pathExists(existing)) {
      return existing;
    }
  }
  const ext = inferExtension(manifest.source_video.input);
  const outputPath = path.join(runDir, 'source', `source-video${ext}`);
  await copyOrDownload(manifest.source_video.input, outputPath);
  manifest.source_video.local_path = rel(runDir, outputPath);
  return outputPath;
};

const writeAgentTemplates = async (runDir, manifest) => {
  await writeJson(path.join(runDir, 'agent', 'translation-plan.json'), {
    status: 'draft',
    source_language: manifest.languages.source,
    target_language: manifest.languages.target,
    intent: 'Agent-authored translation and timing plan. Edit this file before rendering TTS.',
    glossary: [],
    style_notes: [],
    timing_notes: [],
    decisions: []
  });
  await fs.writeFile(
    path.join(runDir, 'agent', 'target-script.srt'),
    [
      '1',
      '00:00:00,000 --> 00:00:01,000',
      '[Agent writes the target-language dubbing script here after transcription.]',
      ''
    ].join('\n')
  );
  await fs.writeFile(
    path.join(runDir, 'agent', 'qa-notes.md'),
    [
      '# QA Notes',
      '',
      '- Status: draft',
      '- Listen-through notes:',
      '- Timing repairs:',
      '- Final acceptance: pending',
      ''
    ].join('\n')
  );
};

const initRun = async (args) => {
  const config = await loadConfig(cwd);
  const videoInput = typeof args.video === 'string' && args.video.trim()
    ? args.video.trim()
    : await findInputVideo();
  const sourceLanguage = args.source || config.languages.source;
  const targetLanguage = args.target || config.languages.target;
  const runId = args.id || createRunId();
  const runDir = resolveRunDir(cwd, runId);

  for (const dir of ['source', 'agent', 'render/tts', 'output', 'tmp']) {
    await ensureDir(path.join(runDir, dir));
  }

  const manifest = createManifest({
    runId,
    videoInput,
    sourceLanguage,
    targetLanguage
  });

  if (!/^https?:\/\//iu.test(videoInput)) {
    const sourceVideoPath = path.join(runDir, 'source', `source-video${inferExtension(videoInput)}`);
    await copyOrDownload(videoInput, sourceVideoPath);
    manifest.source_video.local_path = rel(runDir, sourceVideoPath);
  }

  await writeAgentTemplates(runDir, manifest);
  markStep(manifest, 'init-run');
  await writeManifest(runDir, manifest);
  console.log(`Created run ${runId}`);
  console.log(`Run directory: ${runDir}`);
};

const transcribe = async (args) => {
  const config = await loadConfig(cwd);
  const { runDir, manifest } = await getRun(args);
  const videoPath = await ensureSourceVideo(runDir, manifest);
  const audioPath = path.join(runDir, 'source', 'source-audio.wav');
  await extractAudio({ ffmpegPath: config.media.ffmpegPath, videoPath, outputPath: audioPath });

  const transcript = await transcribeAudioOpenAi({
    audioPath,
    language: manifest.languages.source,
    model: config.openai.transcriptionModel,
    responseFormat: config.openai.responseFormat,
    prompt: config.openai.prompt
  });
  const durationSec = await probeDurationSec({ ffprobePath: config.media.ffprobePath, inputPath: audioPath });
  const sourceSrtEntries = transcriptTextToDraftSrtEntries(transcript.text || '', durationSec);
  if (sourceSrtEntries.length === 0) {
    throw new Error('OpenAI transcription did not return usable text');
  }

  const transcriptPath = path.join(runDir, 'source', 'transcript.openai.json');
  const srtPath = path.join(runDir, 'source', 'source.srt');
  await writeJson(transcriptPath, transcript);
  await fs.writeFile(srtPath, serializeSrt(sourceSrtEntries));

  manifest.artifacts.source_audio = rel(runDir, audioPath);
  manifest.artifacts.source_transcript_json = rel(runDir, transcriptPath);
  manifest.artifacts.source_srt = rel(runDir, srtPath);
  markStep(manifest, 'transcribe', {
    provider: 'openai',
    model: config.openai.transcriptionModel,
    segment_count: sourceSrtEntries.length,
    timing_mode: 'duration_weighted_draft'
  });
  await writeManifest(runDir, manifest);
  console.log(`Wrote ${rel(runDir, transcriptPath)}`);
  console.log(`Wrote ${rel(runDir, srtPath)}`);
};

const collectAudioSamples = async (samplesDir) => {
  const entries = await fs.readdir(samplesDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /\.(wav|mp3|m4a|flac|ogg)$/iu.test(entry.name))
    .map((entry) => path.join(samplesDir, entry.name));
};

const cloneVoice = async (args) => {
  const config = await loadConfig(cwd);
  const { runId, runDir, manifest } = await getRun(args);
  const samplesDir = requireArg(args, 'samples');
  const consent = parseBoolean(args.consent) || config.voiceCloning.consentConfirmed;
  if (!consent) {
    throw new Error('Instant Voice Clone requires explicit consent. Pass --consent true or set voiceCloning.consentConfirmed in dub.config.json.');
  }

  const samplePaths = await collectAudioSamples(samplesDir);
  if (samplePaths.length === 0) {
    throw new Error(`No audio samples found in ${samplesDir}`);
  }

  const name = args.name || `video-dub-${runId}`;
  const response = await createInstantVoiceClone({
    samplePaths,
    name,
    removeBackgroundNoise: parseBoolean(args['remove-background-noise']) || config.voiceCloning.removeBackgroundNoise,
    description: args.description || `Instant clone for video-dub run ${runId}`,
    labels: {
      source: 'video-dub',
      run_id: runId
    }
  });

  const voiceDir = path.join(runDir, 'render', 'voice');
  await writeJson(path.join(voiceDir, 'ivc-response.json'), response);
  manifest.voice = {
    voice_id: response.voice_id,
    source: 'elevenlabs_ivc',
    created_at: new Date().toISOString(),
    requires_verification: Boolean(response.requires_verification)
  };
  markStep(manifest, 'clone-voice', { sample_count: samplePaths.length });
  await writeManifest(runDir, manifest);
  console.log(`Created ElevenLabs IVC voice ${response.voice_id}`);
};

const renderTts = async (args) => {
  const config = await loadConfig(cwd);
  const { runDir, manifest } = await getRun(args);
  const targetSrtPath = path.join(runDir, manifest.artifacts.target_srt);
  const entries = parseSrt(await fs.readFile(targetSrtPath, 'utf8'));
  const voiceId = args.voice || manifest.voice.voice_id || config.elevenlabs.defaultVoiceId;
  if (!voiceId) {
    throw new Error('No voice ID configured. Run clone-voice, pass --voice, or set ELEVENLABS_VOICE_ID.');
  }

  const segments = [];
  for (const entry of entries) {
    const indexLabel = String(entry.index).padStart(4, '0');
    const response = await ttsWithTimestamps({
      voiceId,
      text: entry.text,
      languageCode: manifest.languages.target,
      modelId: config.elevenlabs.ttsModel,
      voiceSettings: config.elevenlabs.voiceSettings,
      outputFormat: config.elevenlabs.outputFormat
    });
    const rawPath = path.join(runDir, 'render', 'tts', `${indexLabel}.mp3`);
    const jsonPath = path.join(runDir, 'render', 'tts', `${indexLabel}.json`);
    await writeBase64Audio(rawPath, response.audio_base64);
    await writeJson(jsonPath, response);

    const targetDurationMs = Math.round((entry.endSec - entry.startSec) * 1000);
    const actualDurationMs = getTtsAlignmentDurationMs(response) ?? targetDurationMs;
    const tempoPlan = calculateTempoPlan({
      actualDurationMs,
      targetDurationMs,
      minTempo: config.media.minTempo,
      maxTempo: config.media.maxTempo
    });
    const fittedPath = path.join(runDir, 'render', 'tts', `${indexLabel}.wav`);
    await fitAudio({
      ffmpegPath: config.media.ffmpegPath,
      inputPath: rawPath,
      outputPath: fittedPath,
      tempo: tempoPlan.appliedTempo
    });

    segments.push({
      index: entry.index,
      start: entry.start,
      end: entry.end,
      startSec: entry.startSec,
      endSec: entry.endSec,
      text: entry.text,
      rawPath: rel(runDir, rawPath),
      fittedPath: rel(runDir, fittedPath),
      alignmentPath: rel(runDir, jsonPath),
      targetDurationMs,
      actualDurationMs,
      ...tempoPlan
    });
    console.log(`Rendered segment ${entry.index}/${entries.length}`);
  }

  const segmentsPath = path.join(runDir, 'render', 'tts', 'segments.json');
  await writeJson(segmentsPath, { voiceId, segments });
  manifest.voice.voice_id = voiceId;
  manifest.artifacts.tts_segments = rel(runDir, segmentsPath);
  markStep(manifest, 'render-tts', { segment_count: segments.length, voice_id: voiceId });
  await writeManifest(runDir, manifest);
  console.log(`Wrote ${rel(runDir, segmentsPath)}`);
};

const measure = async (args) => {
  const config = await loadConfig(cwd);
  const { runDir, manifest } = await getRun(args);
  if (!manifest.artifacts.tts_segments) {
    throw new Error('Missing render/tts/segments.json. Run render-tts first.');
  }
  const entries = parseSrt(await fs.readFile(path.join(runDir, manifest.artifacts.target_srt), 'utf8'));
  const segmentData = await readJson(path.join(runDir, manifest.artifacts.tts_segments));
  const forcedAlignments = [];

  for (const segment of segmentData.segments) {
    const audioPath = path.join(runDir, segment.fittedPath);
    const alignment = await forcedAlignment({ audioPath, text: segment.text });
    forcedAlignments.push({
      index: segment.index,
      ...alignment
    });
    console.log(`Measured segment ${segment.index}/${segmentData.segments.length}`);
  }

  const alignmentPath = path.join(runDir, 'render', 'alignment.json');
  const reportPath = path.join(runDir, 'render', 'timing-report.json');
  const report = buildTimingReport({
    entries,
    renderedSegments: segmentData.segments,
    forcedAlignments,
    thresholds: config.timing
  });
  await writeJson(alignmentPath, { segments: forcedAlignments });
  await writeJson(reportPath, report);
  manifest.artifacts.forced_alignment = rel(runDir, alignmentPath);
  manifest.artifacts.timing_report = rel(runDir, reportPath);
  markStep(manifest, 'measure', report.summary);
  await writeManifest(runDir, manifest);
  console.log(`Wrote ${rel(runDir, reportPath)} passReady=${report.passReady}`);
};

const assemble = async (args) => {
  const config = await loadConfig(cwd);
  const { runDir, manifest } = await getRun(args);
  if (!manifest.artifacts.tts_segments) {
    throw new Error('Missing rendered TTS segments. Run render-tts first.');
  }
  const videoPath = await ensureSourceVideo(runDir, manifest);
  const sourceAudioPath = manifest.artifacts.source_audio
    ? path.join(runDir, manifest.artifacts.source_audio)
    : path.join(runDir, 'source', 'source-audio.wav');
  if (!(await pathExists(sourceAudioPath))) {
    await extractAudio({ ffmpegPath: config.media.ffmpegPath, videoPath, outputPath: sourceAudioPath });
    manifest.artifacts.source_audio = rel(runDir, sourceAudioPath);
  }

  const demucsDir = path.join(runDir, 'render', 'demucs');
  const stems = await separateBackgroundWithDemucs({
    demucsPath: config.media.demucsPath,
    demucsModel: config.media.demucsModel,
    audioPath: sourceAudioPath,
    outputDir: demucsDir
  });

  const segmentData = await readJson(path.join(runDir, manifest.artifacts.tts_segments));
  const segmentPaths = segmentData.segments.map((segment) => path.join(runDir, segment.fittedPath));
  const delaysMs = segmentData.segments.map((segment) => Math.round(segment.startSec * 1000));
  const mixedAudioPath = path.join(runDir, 'render', 'mixed-audio.wav');
  await mixAudio({
    ffmpegPath: config.media.ffmpegPath,
    backgroundPath: stems.backgroundPath,
    segmentPaths,
    outputPath: mixedAudioPath,
    backgroundVolume: Number(args['background-volume'] || config.media.backgroundVolume),
    delaysMs
  });

  const dubbedPath = path.join(runDir, 'output', 'dubbed.mp4');
  await replaceVideoAudio({
    ffmpegPath: config.media.ffmpegPath,
    videoPath,
    audioPath: mixedAudioPath,
    outputPath: dubbedPath
  });

  manifest.artifacts.dubbed_video = rel(runDir, dubbedPath);
  const publishedPath = await buildPublishedOutputPath({
    manifest,
    targetLanguage: manifest.languages.target
  });
  await fs.copyFile(dubbedPath, publishedPath);

  manifest.artifacts.published_video = path.relative(cwd, publishedPath).replace(/\\/g, '/');
  markStep(manifest, 'assemble', {
    segment_count: segmentPaths.length,
    published_video: manifest.artifacts.published_video
  });
  await writeManifest(runDir, manifest);
  console.log(`Wrote ${rel(runDir, dubbedPath)}`);
  console.log(`Published ${manifest.artifacts.published_video}`);
};

const commands = {
  'init-run': initRun,
  transcribe,
  'clone-voice': cloneVoice,
  'render-tts': renderTts,
  measure,
  assemble
};

const npmArgOrders = {
  'init-run': ['video', 'source', 'target', 'id'],
  transcribe: ['run'],
  'clone-voice': ['run', 'samples', 'consent', 'name', 'description', 'remove-background-noise'],
  'render-tts': ['run', 'voice'],
  measure: ['run'],
  assemble: ['run', 'background-volume']
};

const normalizeNpmArgs = (command, args) => {
  const pendingValues = [...args._];
  for (const key of npmArgOrders[command] || []) {
    if ((args[key] === true || args[key] === 'true') && pendingValues.length > 0) {
      args[key] = pendingValues.shift();
    }
  }
  args._ = pendingValues;
  return args;
};

const main = async () => {
  const [command, ...rest] = process.argv.slice(2);
  if (!commands[command]) {
    throw new Error(`Unknown command "${command || ''}". Use one of: ${Object.keys(commands).join(', ')}`);
  }
  await commands[command](normalizeNpmArgs(command, parseArgs(rest)));
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
