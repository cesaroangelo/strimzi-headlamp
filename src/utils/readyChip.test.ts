import { readyChipProps, resourceStatus, type ReadyLike } from './readyChip';

describe('readyChipProps', () => {
  it.each([
    ['True', 'Ready', 'success'],
    ['False', 'Not ready', 'warning'],
    ['Reconciling', 'Not ready', 'warning'],
    ['Unknown', 'Unknown', 'default'],
    [undefined, 'Unknown', 'default'],
  ])('shows a condition with status %s as %s', (status, label, color) => {
    expect(readyChipProps(status)).toEqual({ label, color });
  });
});

describe('resourceStatus', () => {
  const failed = { type: 'NotReady', status: 'True', message: 'No quorum' };

  it('gives the reason of a resource that is not ready', () => {
    const resource: ReadyLike = { metadata: {}, status: { conditions: [failed] } };
    expect(resourceStatus(resource)).toEqual({
      label: 'Not ready',
      color: 'warning',
      reason: 'No quorum',
    });
  });

  it('shows Paused, with no reason, whatever the condition says', () => {
    const metadata = { annotations: { 'strimzi.io/pause-reconciliation': 'true' } };
    const paused = { label: 'Paused', color: 'warning' };
    expect(resourceStatus({ metadata })).toEqual(paused);
    expect(resourceStatus({ metadata, status: { conditions: [failed] } })).toEqual(paused);
  });
});
