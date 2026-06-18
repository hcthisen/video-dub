import { parseSrtTimestamp } from './srt.js';

const lastNumber = (values) => values.filter(Number.isFinite).at(-1);

export const getTtsAlignmentDurationMs = (ttsResponse) => {
  const alignment = ttsResponse?.normalized_alignment || ttsResponse?.alignment || {};
  const ends = alignment.character_end_times_seconds || [];
  const lastEnd = lastNumber(ends);
  return Number.isFinite(lastEnd) ? Math.round(lastEnd * 1000) : null;
};

export const calculateTempoPlan = ({ actualDurationMs, targetDurationMs, minTempo = 0.92, maxTempo = 1.12 }) => {
  if (!Number.isFinite(actualDurationMs) || actualDurationMs <= 0 || !Number.isFinite(targetDurationMs) || targetDurationMs <= 0) {
    return {
      requestedTempo: 1,
      appliedTempo: 1,
      clamped: false,
      fittedDurationMs: actualDurationMs || null,
      overflowMs: 0
    };
  }
  const requestedTempo = actualDurationMs / targetDurationMs;
  const appliedTempo = Math.min(maxTempo, Math.max(minTempo, requestedTempo));
  const fittedDurationMs = Math.round(actualDurationMs / appliedTempo);
  return {
    requestedTempo: Number(requestedTempo.toFixed(4)),
    appliedTempo: Number(appliedTempo.toFixed(4)),
    clamped: Math.abs(requestedTempo - appliedTempo) > 0.001,
    fittedDurationMs,
    overflowMs: Math.max(0, fittedDurationMs - targetDurationMs)
  };
};

export const buildTimingReport = ({ entries, renderedSegments, forcedAlignments = [], thresholds = {} }) => {
  const maxOverflowMs = thresholds.maxOverflowMs ?? 700;
  const alignmentLossWarning = thresholds.alignmentLossWarning ?? 0.35;
  const issues = [];
  const segments = entries.map((entry, index) => {
    const rendered = renderedSegments[index] || {};
    const alignment = forcedAlignments[index] || null;
    const startSec = entry.startSec ?? parseSrtTimestamp(entry.start);
    const endSec = entry.endSec ?? parseSrtTimestamp(entry.end);
    const targetDurationMs = Math.round((endSec - startSec) * 1000);
    const actualDurationMs = rendered.fittedDurationMs ?? rendered.actualDurationMs ?? null;
    const overflowMs = Number.isFinite(actualDurationMs) ? Math.max(0, actualDurationMs - targetDurationMs) : null;
    const occupancy = Number.isFinite(actualDurationMs) && targetDurationMs > 0
      ? Number((actualDurationMs / targetDurationMs).toFixed(3))
      : null;

    if (overflowMs != null && overflowMs > maxOverflowMs) {
      issues.push({
        severity: 'error',
        code: 'overflow',
        index: entry.index,
        overflowMs,
        maxOverflowMs,
        message: `Segment ${entry.index} exceeds its target window by ${overflowMs}ms.`
      });
    }
    if (rendered.clamped) {
      issues.push({
        severity: 'warning',
        code: 'tempo_clamped',
        index: entry.index,
        requestedTempo: rendered.requestedTempo,
        appliedTempo: rendered.appliedTempo,
        message: `Segment ${entry.index} required tempo outside the configured clamp.`
      });
    }
    if (Number.isFinite(alignment?.loss) && alignment.loss > alignmentLossWarning) {
      issues.push({
        severity: 'warning',
        code: 'alignment_loss',
        index: entry.index,
        loss: alignment.loss,
        message: `Segment ${entry.index} has forced-alignment loss ${alignment.loss}.`
      });
    }

    return {
      index: entry.index,
      start: entry.start,
      end: entry.end,
      targetDurationMs,
      actualDurationMs,
      overflowMs,
      occupancy,
      text: entry.text,
      audioPath: rendered.fittedPath || rendered.rawPath || null,
      alignmentLoss: alignment?.loss ?? null
    };
  });

  const blockingIssueCount = issues.filter((issue) => issue.severity === 'error' || issue.severity === 'critical').length;
  return {
    passReady: blockingIssueCount === 0,
    summary: {
      segmentCount: segments.length,
      issueCount: issues.length,
      blockingIssueCount,
      maxOverflowMs: segments.reduce((max, segment) => Math.max(max, segment.overflowMs || 0), 0)
    },
    issues,
    segments
  };
};
