import {
  connectorTypeMeaning,
  connectorTypeName,
  countFailedTasks,
  isRestartRequested,
  restartConnectorPatch,
  restartTaskPatch,
  runtimeStateColor,
  taskRestartRequested,
} from './connectorActions';

const connector = (annotations?: Record<string, string>) => ({ metadata: { annotations } });

describe('restart patches', () => {
  it('asks for a connector restart with the Strimzi annotation', () => {
    expect(restartConnectorPatch()).toEqual({
      metadata: { annotations: { 'strimzi.io/restart': 'true' } },
    });
  });

  it('asks for a task restart with the task id as a string', () => {
    expect(restartTaskPatch(0)).toEqual({
      metadata: { annotations: { 'strimzi.io/restart-task': '0' } },
    });
    expect(restartTaskPatch(12)).toEqual({
      metadata: { annotations: { 'strimzi.io/restart-task': '12' } },
    });
  });
});

describe('pending restarts', () => {
  it('sees a connector restart the operator has not handled yet', () => {
    expect(isRestartRequested(connector({ 'strimzi.io/restart': 'true' }))).toBe(true);
    expect(isRestartRequested(connector({ 'strimzi.io/restart': 'True' }))).toBe(true);
    expect(isRestartRequested(connector({ 'strimzi.io/restart': 'false' }))).toBe(false);
    expect(isRestartRequested(connector())).toBe(false);
  });

  it('reads the task whose restart is pending, including task 0', () => {
    expect(taskRestartRequested(connector({ 'strimzi.io/restart-task': '0' }))).toBe(0);
    expect(taskRestartRequested(connector({ 'strimzi.io/restart-task': '3' }))).toBe(3);
  });

  it('ignores a missing or malformed task annotation', () => {
    expect(taskRestartRequested(connector())).toBeUndefined();
    expect(taskRestartRequested(connector({ 'strimzi.io/restart-task': 'abc' }))).toBeUndefined();
    expect(taskRestartRequested(connector({ 'strimzi.io/restart-task': '' }))).toBeUndefined();
  });
});

describe('runtimeStateColor', () => {
  it('maps Kafka Connect states, in any case', () => {
    expect(runtimeStateColor('RUNNING')).toBe('success');
    expect(runtimeStateColor('running')).toBe('success');
    expect(runtimeStateColor('FAILED')).toBe('error');
    expect(runtimeStateColor('PAUSED')).toBe('warning');
    expect(runtimeStateColor('UNASSIGNED')).toBe('warning');
    expect(runtimeStateColor('STOPPED')).toBe('default');
    expect(runtimeStateColor(undefined)).toBe('default');
  });
});

describe('countFailedTasks', () => {
  it('counts tasks in the FAILED state', () => {
    expect(
      countFailedTasks([
        { id: 0, state: 'RUNNING' },
        { id: 1, state: 'FAILED' },
        { id: 2, state: 'failed' },
      ])
    ).toBe(2);
  });

  it('is zero without tasks', () => {
    expect(countFailedTasks(undefined)).toBe(0);
    expect(countFailedTasks([])).toBe(0);
  });
});

describe('connector type', () => {
  it('says which way a connector moves data', () => {
    expect(connectorTypeName('source')).toBe('Source');
    expect(connectorTypeName('SINK')).toBe('Sink');
    expect(connectorTypeName(undefined)).toBe('-');
    expect(connectorTypeMeaning('source')).toBe('Source: writes to Kafka');
    expect(connectorTypeMeaning('sink')).toBe('Sink: reads from Kafka');
    expect(connectorTypeMeaning(undefined)).toBe('Not reported yet');
  });
});
