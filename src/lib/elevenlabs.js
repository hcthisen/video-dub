import fs from 'node:fs/promises';
import path from 'node:path';

export const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

export const requireElevenLabsApiKey = () => {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY is not configured');
  }
  return apiKey;
};

export const buildTtsWithTimestampsRequest = ({
  voiceId,
  text,
  modelId = 'eleven_multilingual_v2',
  languageCode = null,
  voiceSettings = {},
  outputFormat = 'mp3_44100_128'
}) => ({
  url: `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${encodeURIComponent(outputFormat)}`,
  body: {
    text,
    model_id: modelId,
    ...(languageCode ? { language_code: languageCode } : {}),
    voice_settings: voiceSettings
  }
});

export const buildIvcFields = ({ name, removeBackgroundNoise = false, description = '', labels = null }) => ({
  name,
  remove_background_noise: String(Boolean(removeBackgroundNoise)),
  ...(description ? { description } : {}),
  ...(labels ? { labels: JSON.stringify(labels) } : {})
});

const fileToBlob = async (filePath) => new Blob([await fs.readFile(filePath)], {
  type: getContentType(filePath)
});

const getContentType = (filePath) => {
  switch (path.extname(filePath).toLowerCase()) {
    case '.wav': return 'audio/wav';
    case '.mp3': return 'audio/mpeg';
    case '.m4a': return 'audio/mp4';
    case '.flac': return 'audio/flac';
    case '.ogg': return 'audio/ogg';
    default: return 'application/octet-stream';
  }
};

export const createInstantVoiceClone = async ({
  samplePaths,
  name,
  removeBackgroundNoise = false,
  description = '',
  labels = null,
  apiKey = requireElevenLabsApiKey()
}) => {
  const form = new FormData();
  const fields = buildIvcFields({ name, removeBackgroundNoise, description, labels });
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  for (const samplePath of samplePaths) {
    form.append('files', await fileToBlob(samplePath), path.basename(samplePath));
  }

  const response = await fetch(`${ELEVENLABS_API_BASE}/voices/add`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form
  });
  if (!response.ok) {
    throw new Error(`ElevenLabs IVC failed (${response.status}): ${await response.text()}`);
  }
  return response.json();
};

export const ttsWithTimestamps = async ({
  voiceId,
  text,
  languageCode,
  modelId,
  voiceSettings,
  outputFormat,
  apiKey = requireElevenLabsApiKey()
}) => {
  const request = buildTtsWithTimestampsRequest({
    voiceId,
    text,
    modelId,
    languageCode,
    voiceSettings,
    outputFormat
  });
  const response = await fetch(request.url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(request.body)
  });
  if (!response.ok) {
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${await response.text()}`);
  }
  return response.json();
};

export const forcedAlignment = async ({ audioPath, text, apiKey = requireElevenLabsApiKey() }) => {
  const form = new FormData();
  form.append('file', await fileToBlob(audioPath), path.basename(audioPath));
  form.append('text', text);

  const response = await fetch(`${ELEVENLABS_API_BASE}/forced-alignment`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form
  });
  if (!response.ok) {
    throw new Error(`ElevenLabs forced alignment failed (${response.status}): ${await response.text()}`);
  }
  return response.json();
};
