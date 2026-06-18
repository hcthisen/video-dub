import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

export const ensureDir = async (dir) => {
  await fs.mkdir(dir, { recursive: true });
};

export const writeJson = async (filePath, value) => {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
};

export const readJson = async (filePath) => JSON.parse(await fs.readFile(filePath, 'utf8'));

export const pathExists = async (filePath) => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

export const isHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const copyOrDownload = async (input, outputPath) => {
  await ensureDir(path.dirname(outputPath));
  if (isHttpUrl(input)) {
    const response = await fetch(input);
    if (!response.ok) {
      throw new Error(`Failed to download ${input}: HTTP ${response.status}`);
    }
    if (!response.body) {
      throw new Error(`Download returned no body: ${input}`);
    }
    await pipeline(response.body, createWriteStream(outputPath));
    return outputPath;
  }

  await fs.copyFile(input, outputPath);
  return outputPath;
};

export const inferExtension = (input, fallback = '.mp4') => {
  try {
    const parsed = new URL(input);
    const ext = path.extname(parsed.pathname);
    return ext || fallback;
  } catch {
    const ext = path.extname(input);
    return ext || fallback;
  }
};
