import path from 'node:path';
import { readJson, writeJson } from './fs-utils.js';

export const RUNS_DIR = 'runs';

export const createRunId = () => {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const suffix = Math.random().toString(16).slice(2, 8);
  return `${stamp}-${suffix}`;
};

export const resolveRunDir = (cwd, runId) => path.join(cwd, RUNS_DIR, runId);

export const manifestPath = (runDir) => path.join(runDir, 'manifest.json');

export const createManifest = ({ runId, videoInput, sourceLanguage, targetLanguage, sourceVideoPath = null }) => ({
  schema_version: 1,
  pipeline: 'agent-elevenlabs-v1',
  run_id: runId,
  created_at: new Date().toISOString(),
  languages: {
    source: sourceLanguage,
    target: targetLanguage
  },
  source_video: {
    input: videoInput,
    local_path: sourceVideoPath
  },
  voice: {
    voice_id: null,
    source: null,
    created_at: null
  },
  artifacts: {
    source_audio: null,
    source_transcript_json: null,
    source_srt: null,
    target_srt: 'agent/target-script.srt',
    tts_segments: null,
    forced_alignment: null,
    timing_report: null,
    dubbed_video: null,
    published_video: null
  },
  steps: {}
});

export const validateManifest = (manifest) => {
  const errors = [];
  if (manifest?.schema_version !== 1) errors.push('schema_version must be 1');
  if (manifest?.pipeline !== 'agent-elevenlabs-v1') errors.push('pipeline must be agent-elevenlabs-v1');
  if (!manifest?.run_id) errors.push('run_id is required');
  if (!manifest?.languages?.source) errors.push('languages.source is required');
  if (!manifest?.languages?.target) errors.push('languages.target is required');
  if (!manifest?.source_video?.input) errors.push('source_video.input is required');
  return { valid: errors.length === 0, errors };
};

export const readManifest = async (runDir) => {
  const manifest = await readJson(manifestPath(runDir));
  const validation = validateManifest(manifest);
  if (!validation.valid) {
    throw new Error(`Invalid run manifest: ${validation.errors.join('; ')}`);
  }
  return manifest;
};

export const writeManifest = async (runDir, manifest) => {
  const validation = validateManifest(manifest);
  if (!validation.valid) {
    throw new Error(`Invalid run manifest: ${validation.errors.join('; ')}`);
  }
  await writeJson(manifestPath(runDir), manifest);
};

export const markStep = (manifest, step, data = {}) => {
  manifest.steps[step] = {
    status: 'completed',
    completed_at: new Date().toISOString(),
    ...data
  };
  return manifest;
};
