import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTimingReport, calculateTempoPlan, getTtsAlignmentDurationMs } from '../src/lib/timing.js';

test('getTtsAlignmentDurationMs reads normalized alignment end time', () => {
  assert.equal(getTtsAlignmentDurationMs({
    normalized_alignment: {
      character_end_times_seconds: [0.1, 0.5, 1.25]
    }
  }), 1250);
});

test('calculateTempoPlan reports clamp and overflow', () => {
  const plan = calculateTempoPlan({
    actualDurationMs: 3000,
    targetDurationMs: 2000,
    minTempo: 0.92,
    maxTempo: 1.12
  });
  assert.equal(plan.requestedTempo, 1.5);
  assert.equal(plan.appliedTempo, 1.12);
  assert.equal(plan.clamped, true);
  assert.equal(plan.overflowMs > 0, true);
});

test('buildTimingReport flags overflow and tempo clamp', () => {
  const report = buildTimingReport({
    entries: [
      {
        index: 1,
        start: '00:00:00,000',
        end: '00:00:02,000',
        text: 'Hallo.'
      }
    ],
    renderedSegments: [
      {
        actualDurationMs: 3200,
        fittedDurationMs: 2800,
        clamped: true,
        requestedTempo: 1.6,
        appliedTempo: 1.12
      }
    ],
    forcedAlignments: [{ loss: 0.1 }],
    thresholds: { maxOverflowMs: 700 }
  });

  assert.equal(report.passReady, false);
  assert.equal(report.summary.blockingIssueCount, 1);
  assert.equal(report.issues.some((issue) => issue.code === 'overflow'), true);
  assert.equal(report.issues.some((issue) => issue.code === 'tempo_clamped'), true);
});
