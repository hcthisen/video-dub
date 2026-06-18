const timestampPattern = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/;

export const parseSrtTimestamp = (timestamp) => {
  const match = String(timestamp || '').trim().match(timestampPattern);
  if (!match) {
    throw new Error(`Invalid SRT timestamp: ${timestamp}`);
  }
  const [, hh, mm, ss, ms] = match;
  return (Number(hh) * 3600) + (Number(mm) * 60) + Number(ss) + (Number(ms) / 1000);
};

export const formatSrtTimestamp = (seconds) => {
  const totalMs = Math.max(0, Math.round(Number(seconds || 0) * 1000));
  const ms = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
};

export const parseSrt = (content) => {
  const blocks = String(content || '').replace(/\r/g, '').trim().split(/\n{2,}/u).filter(Boolean);
  return blocks.map((block, position) => {
    const lines = block.split('\n');
    const indexLine = /^\d+$/.test(lines[0]?.trim()) ? lines.shift() : String(position + 1);
    const timingLine = lines.shift();
    const timingMatch = timingLine?.match(/^(.+?)\s+-->\s+(.+?)$/);
    if (!timingMatch) {
      throw new Error(`Invalid SRT block ${indexLine}: missing timing line`);
    }
    const text = lines.join('\n').trim();
    return {
      index: Number(indexLine),
      start: timingMatch[1].trim(),
      end: timingMatch[2].trim(),
      startSec: parseSrtTimestamp(timingMatch[1].trim()),
      endSec: parseSrtTimestamp(timingMatch[2].trim()),
      text
    };
  });
};

export const serializeSrt = (entries) => entries.map((entry, index) => [
  String(entry.index ?? index + 1),
  `${entry.start} --> ${entry.end}`,
  String(entry.text || '').trim()
].join('\n')).join('\n\n') + '\n';

const shouldCloseEntry = ({ word, wordsInEntry, startSec, endSec }) => {
  const text = String(word.text || '');
  return /[.!?]$/u.test(text)
    || wordsInEntry >= 14
    || (endSec - startSec) >= 3.8;
};

export const wordsToSrtEntries = (words) => {
  const entries = [];
  let current = [];
  let startSec = null;
  let endSec = null;

  const flush = () => {
    if (current.length === 0 || startSec == null || endSec == null) {
      current = [];
      return;
    }
    entries.push({
      index: entries.length + 1,
      start: formatSrtTimestamp(startSec),
      end: formatSrtTimestamp(endSec),
      startSec,
      endSec,
      text: current.join(' ').replace(/\s+([,.!?;:])/gu, '$1').trim()
    });
    current = [];
    startSec = null;
    endSec = null;
  };

  for (const word of words || []) {
    if (word.type && word.type !== 'word') {
      continue;
    }
    const text = String(word.text || '').trim();
    if (!text || !Number.isFinite(word.start) || !Number.isFinite(word.end)) {
      continue;
    }
    if (startSec == null) {
      startSec = word.start;
    }
    endSec = word.end;
    current.push(text);
    if (shouldCloseEntry({ word, wordsInEntry: current.length, startSec, endSec })) {
      flush();
    }
  }
  flush();
  return entries;
};

const splitSentences = (text) => {
  const matches = String(text || '').match(/[^.!?\n]+[.!?]*/gu);
  return (matches || [])
    .map((sentence) => sentence.replace(/\s+/gu, ' ').trim())
    .filter(Boolean);
};

export const transcriptTextToDraftSrtEntries = (text, durationSec) => {
  const sentences = splitSentences(text);
  const totalDuration = Math.max(1, Number(durationSec || 0));
  if (sentences.length === 0) {
    return [];
  }

  const weights = sentences.map((sentence) => Math.max(8, sentence.length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;

  return sentences.map((sentence, index) => {
    const isLast = index === sentences.length - 1;
    const segmentDuration = isLast
      ? Math.max(0.25, totalDuration - cursor)
      : Math.max(0.75, totalDuration * (weights[index] / totalWeight));
    const startSec = cursor;
    const endSec = isLast ? totalDuration : Math.min(totalDuration, cursor + segmentDuration);
    cursor = endSec;
    return {
      index: index + 1,
      start: formatSrtTimestamp(startSec),
      end: formatSrtTimestamp(endSec),
      startSec,
      endSec,
      text: sentence
    };
  });
};
