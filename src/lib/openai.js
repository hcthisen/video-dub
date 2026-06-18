import fs from 'node:fs/promises';
import path from 'node:path';

export const OPENAI_API_BASE = 'https://api.openai.com/v1';

export const requireOpenAiApiKey = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured');
  }
  return apiKey;
};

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

export const buildOpenAiTranscriptionFields = ({
  model = 'gpt-4o-transcribe',
  language,
  responseFormat = 'json',
  prompt = ''
}) => ({
  model,
  response_format: responseFormat,
  ...(language ? { language } : {}),
  ...(prompt ? { prompt } : {})
});

export const transcribeAudioOpenAi = async ({
  audioPath,
  language,
  model = 'gpt-4o-transcribe',
  responseFormat = 'json',
  prompt = '',
  apiKey = requireOpenAiApiKey()
}) => {
  const form = new FormData();
  const fields = buildOpenAiTranscriptionFields({ model, language, responseFormat, prompt });
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  form.append('file', new Blob([await fs.readFile(audioPath)], { type: getContentType(audioPath) }), path.basename(audioPath));

  const response = await fetch(`${OPENAI_API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });

  if (!response.ok) {
    throw new Error(`OpenAI transcription failed (${response.status}): ${await response.text()}`);
  }

  if (responseFormat === 'text') {
    return { text: await response.text() };
  }
  return response.json();
};
