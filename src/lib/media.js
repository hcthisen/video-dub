import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ensureDir } from './fs-utils.js';

export const runProcess = (command, args, options = {}) => new Promise((resolve, reject) => {
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    ...options
  });
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
  child.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });
  child.on('error', reject);
  child.on('close', (code) => {
    if (code === 0) {
      resolve({ stdout, stderr });
      return;
    }
    reject(new Error(`${command} exited with code ${code}: ${stderr || stdout}`));
  });
});

export const buildExtractAudioArgs = (inputPath, outputPath) => [
  '-y',
  '-i', inputPath,
  '-vn',
  '-ac', '1',
  '-ar', '44100',
  '-acodec', 'pcm_s16le',
  outputPath
];

export const buildAtempoFilterChain = (tempo) => {
  let remaining = Number(tempo);
  if (!Number.isFinite(remaining) || remaining <= 0) {
    return 'atempo=1';
  }
  const filters = [];
  while (remaining > 2) {
    filters.push('atempo=2');
    remaining /= 2;
  }
  while (remaining < 0.5) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  filters.push(`atempo=${Number(remaining.toFixed(4))}`);
  return filters.join(',');
};

export const buildFitAudioArgs = ({ inputPath, outputPath, tempo = 1 }) => {
  const args = ['-y', '-i', inputPath];
  if (Math.abs(tempo - 1) > 0.001) {
    args.push('-af', buildAtempoFilterChain(tempo));
  }
  args.push('-acodec', 'pcm_s16le', '-ar', '44100', outputPath);
  return args;
};

export const buildReplaceAudioArgs = ({ videoPath, audioPath, outputPath }) => [
  '-y',
  '-i', videoPath,
  '-i', audioPath,
  '-map', '0:v:0',
  '-map', '1:a:0',
  '-c:v', 'copy',
  '-c:a', 'aac',
  '-shortest',
  outputPath
];

export const buildProbeDurationArgs = (inputPath) => [
  '-v', 'error',
  '-show_entries', 'format=duration',
  '-of', 'default=noprint_wrappers=1:nokey=1',
  inputPath
];

export const buildMixFilter = ({ segmentCount, backgroundVolume = 1, delaysMs = [] }) => {
  const parts = [`[0:a]volume=${backgroundVolume}[bg]`];
  const labels = ['[bg]'];
  for (let index = 0; index < segmentCount; index += 1) {
    const inputIndex = index + 1;
    const delay = Math.max(0, Math.round(delaysMs[index] || 0));
    parts.push(`[${inputIndex}:a]adelay=${delay}|${delay}[tts${index}]`);
    labels.push(`[tts${index}]`);
  }
  parts.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:dropout_transition=0[mix]`);
  return parts.join(';');
};

export const buildMixArgs = ({ backgroundPath, segmentPaths, outputPath, backgroundVolume = 1, delaysMs = [] }) => [
  '-y',
  '-i', backgroundPath,
  ...segmentPaths.flatMap((segmentPath) => ['-i', segmentPath]),
  '-filter_complex', buildMixFilter({ segmentCount: segmentPaths.length, backgroundVolume, delaysMs }),
  '-map', '[mix]',
  '-acodec', 'pcm_s16le',
  '-ar', '44100',
  outputPath
];

export const extractAudio = async ({ ffmpegPath, videoPath, outputPath }) => {
  await ensureDir(path.dirname(outputPath));
  await runProcess(ffmpegPath, buildExtractAudioArgs(videoPath, outputPath));
  return outputPath;
};

export const fitAudio = async ({ ffmpegPath, inputPath, outputPath, tempo }) => {
  await ensureDir(path.dirname(outputPath));
  await runProcess(ffmpegPath, buildFitAudioArgs({ inputPath, outputPath, tempo }));
  return outputPath;
};

export const mixAudio = async ({ ffmpegPath, backgroundPath, segmentPaths, outputPath, backgroundVolume, delaysMs }) => {
  await ensureDir(path.dirname(outputPath));
  await runProcess(ffmpegPath, buildMixArgs({ backgroundPath, segmentPaths, outputPath, backgroundVolume, delaysMs }));
  return outputPath;
};

export const replaceVideoAudio = async ({ ffmpegPath, videoPath, audioPath, outputPath }) => {
  await ensureDir(path.dirname(outputPath));
  await runProcess(ffmpegPath, buildReplaceAudioArgs({ videoPath, audioPath, outputPath }));
  return outputPath;
};

export const probeDurationSec = async ({ ffprobePath, inputPath }) => {
  const { stdout } = await runProcess(ffprobePath, buildProbeDurationArgs(inputPath));
  const duration = Number(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`Could not determine duration for ${inputPath}`);
  }
  return duration;
};

export const separateBackgroundWithDemucs = async ({ demucsPath, demucsModel, audioPath, outputDir }) => {
  await ensureDir(outputDir);
  await runProcess(demucsPath, ['-n', demucsModel, '--two-stems', 'vocals', '-o', outputDir, audioPath]);
  const files = await fs.readdir(outputDir, { recursive: true });
  const noVocals = files.find((file) => /no_vocals\.(wav|mp3|flac)$/iu.test(file));
  const vocals = files.find((file) => /vocals\.(wav|mp3|flac)$/iu.test(file) && !/no_vocals/iu.test(file));
  if (!noVocals) {
    throw new Error(`Demucs completed but no no_vocals stem was found in ${outputDir}`);
  }
  return {
    backgroundPath: path.join(outputDir, noVocals),
    vocalsPath: vocals ? path.join(outputDir, vocals) : null
  };
};

export const writeBase64Audio = async (filePath, audioBase64) => {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, Buffer.from(audioBase64, 'base64'));
  return filePath;
};
