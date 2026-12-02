import { describe, expect, it } from 'vitest';
import {
  isReconciliationPaused,
  isRollingUpdateRequested,
  pauseReconciliationPatch,
  podsToRestart,
  rollingUpdatePatch,
} from './clusterActions';

const withAnnotations = (name: string, annotations?: Record<string, string>) => ({
  metadata: { name, annotations },
});

describe('rolling restarts', () => {
  it('asks for a restart with the annotation the operator reads', () => {
    expect(rollingUpdatePatch()).toEqual({
      metadata: { annotations: { 'strimzi.io/manual-rolling-update': 'true' } },
    });
  });

  it.each([
    [undefined, false],
    [{}, false],
    [{ 'strimzi.io/manual-rolling-update': 'true' }, true],
    [{ 'strimzi.io/manual-rolling-update': 'TRUE' }, true],
    [{ 'strimzi.io/manual-rolling-update': 'false' }, false],
    [{ 'strimzi.io/manual-rolling-update': 'yes' }, false],
  ])('reads %j as requested: %s', (annotations, expected) => {
    expect(isRollingUpdateRequested(withAnnotations('pod', annotations))).toBe(expected);
  });

  it('leaves out the pods already waiting for a restart', () => {
    const pods = [
      withAnnotations('a'),
      withAnnotations('b', { 'strimzi.io/manual-rolling-update': 'true' }),
      withAnnotations('c', { other: 'x' }),
    ];
    expect(podsToRestart(pods).map(pod => pod.metadata.name)).toEqual(['a', 'c']);
  });

  it('has nothing to restart while the pods are loading', () => {
    expect(podsToRestart(null)).toEqual([]);
  });
});

describe('paused reconciliation', () => {
  it('pauses with "true" and resumes by removing the annotation', () => {
    expect(pauseReconciliationPatch(true)).toEqual({
      metadata: { annotations: { 'strimzi.io/pause-reconciliation': 'true' } },
    });
    expect(pauseReconciliationPatch(false)).toEqual({
      metadata: { annotations: { 'strimzi.io/pause-reconciliation': null } },
    });
  });

  it.each([
    [undefined, false],
    [{ 'strimzi.io/pause-reconciliation': 'true' }, true],
    [{ 'strimzi.io/pause-reconciliation': 'True' }, true],
    [{ 'strimzi.io/pause-reconciliation': 'false' }, false],
  ])('reads %j as paused: %s', (annotations, expected) => {
    expect(isReconciliationPaused(withAnnotations('main', annotations))).toBe(expected);
  });
});
