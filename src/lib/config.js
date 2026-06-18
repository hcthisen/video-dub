import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_CONFIG = {
  languages: {
    source: 'en',
    target: 'de'
  },
  openai: {
    transcriptionModel: 'gpt-4o-transcribe',
    responseFormat: 'json',
    prompt: ''
  },
  elevenlabs: {
    ttsModel: 'eleven_multilingual_v2',
    outputFormat: 'mp3_44100_128',
    defaultVoiceId: '',
    voiceSettings: {
      speed: 1,
      stability: 0.35,
      similarity_boost: 0.8,
      style: 0.5,
      use_speaker_boost: false
    }
  },
  media: {
    backgroundVolume: 1,
    minTempo: 0.92,
    maxTempo: 1.12,
    ffmpegPath: 'ffmpeg',
    ffprobePath: 'ffprobe',
    demucsPath: 'demucs',
    demucsModel: 'htdemucs'
  },
  timing: {
    maxOverflowMs: 700,
    maxAnchorOffsetMs: 450,
    targetOccupancyMin: 0.65,
    alignmentLossWarning: 0.35
  },
  voiceCloning: {
    consentConfirmed: false,
    removeBackgroundNoise: false
  }
};

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

export const deepMerge = (base, override) => {
  const output = { ...base };
  for (const [key, value] of Object.entries(override || {})) {
    if (isObject(value) && isObject(output[key])) {
      output[key] = deepMerge(output[key], value);
    } else {
      output[key] = value;
    }
  }
  return output;
};

export const loadConfig = async (cwd = process.cwd()) => {
  const configPath = path.join(cwd, 'dub.config.json');
  let fileConfig = {};

  try {
    fileConfig = JSON.parse(await fs.readFile(configPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw new Error(`Failed to read dub.config.json: ${error.message}`);
    }
  }

  const config = deepMerge(DEFAULT_CONFIG, fileConfig);
  config.elevenlabs.defaultVoiceId = process.env.ELEVENLABS_VOICE_ID || config.elevenlabs.defaultVoiceId || '';
  config.media.ffmpegPath = process.env.FFMPEG_PATH || config.media.ffmpegPath;
  config.media.ffprobePath = process.env.FFPROBE_PATH || config.media.ffprobePath;
  config.media.demucsPath = process.env.DEMUCS_PATH || config.media.demucsPath;
  config.voiceCloning.consentConfirmed = ['1', 'true', 'yes'].includes(
    String(process.env.ELEVENLABS_IVC_CONSENT || config.voiceCloning.consentConfirmed || '').toLowerCase()
  );
  return config;
};
