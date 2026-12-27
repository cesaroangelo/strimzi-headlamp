import {
  formatKafkaNodes,
  getClusterMode,
  getConnectorDesiredState,
  getKafkaVersion,
  isKRaftMode,
  notReadyReason,
  readyConditionStatus,
  summariseKafkaNodes,
  topicTargetWarning,
  userHasCredentialsSecret,
  userSecretName,
  userTargetWarning,
  type WithConditions,
} from './resourceHelpers';

describe('readyConditionStatus', () => {
  it('returns the status of the Ready condition', () => {
    const resource = {
      status: {
        conditions: [
          { type: 'Warning', status: 'True' },
          { type: 'Ready', status: 'False' },
        ],
      },
    };
    expect(readyConditionStatus(resource)).toBe('False');
  });

  it('reads a NotReady condition as not ready', () => {
    const resource = {
      status: { conditions: [{ type: 'NotReady', status: 'True' }] },
    };
    expect(readyConditionStatus(resource)).toBe('False');
  });

  it('prefers the Ready condition and ignores a NotReady that is not True', () => {
    expect(
      readyConditionStatus({
        status: {
          conditions: [
            { type: 'NotReady', status: 'True' },
            { type: 'Ready', status: 'True' },
          ],
        },
      })
    ).toBe('True');
    expect(
      readyConditionStatus({ status: { conditions: [{ type: 'NotReady', status: 'False' }] } })
    ).toBeUndefined();
  });

  it('returns undefined without a Ready condition or a status', () => {
    expect(readyConditionStatus({ status: { conditions: [] } })).toBeUndefined();
    expect(readyConditionStatus({})).toBeUndefined();
  });
});

describe('cluster mode', () => {
  it('is ZooKeeper when the spec has a zookeeper section', () => {
    const kafka = { spec: { zookeeper: { replicas: 3 } } };
    expect(isKRaftMode(kafka)).toBe(false);
    expect(getClusterMode(kafka)).toBe('ZooKeeper');
  });

  it('is KRaft otherwise', () => {
    expect(isKRaftMode({ spec: { kafka: {} } })).toBe(true);
    expect(getClusterMode({})).toBe('KRaft');
  });
});

describe('notReadyReason', () => {
  type Conditions = NonNullable<WithConditions['status']>['conditions'];
  const withConditions = (...conditions: NonNullable<Conditions>) => ({ status: { conditions } });

  it('gives the message of the condition that says the resource is not ready', () => {
    const warning = { type: 'Warning', status: 'True', message: 'deprecated' };
    expect(
      notReadyReason(
        withConditions(warning, { type: 'NotReady', status: 'True', message: 'No quorum' })
      )
    ).toBe('No quorum');
    expect(
      notReadyReason(
        withConditions(warning, { type: 'Ready', status: 'False', message: 'No brokers' })
      )
    ).toBe('No brokers');
  });

  it('gives the reason when there is no message', () => {
    const creating = { type: 'NotReady', status: 'True', reason: 'Creating' };
    expect(notReadyReason(withConditions(creating))).toBe('Creating');
  });

  it('gives nothing for a resource that is ready, or not reported yet', () => {
    const ready = { type: 'Ready', status: 'True', message: 'all good' };
    expect(notReadyReason(withConditions(ready))).toBeUndefined();
    expect(notReadyReason(withConditions({ type: 'NotReady', status: 'True' }))).toBeUndefined();
    expect(notReadyReason({})).toBeUndefined();
  });
});

describe('getKafkaVersion', () => {
  it('prefers the version set in the spec', () => {
    const kafka = { spec: { kafka: { version: '4.0.0' } }, status: { kafkaVersion: '4.1.0' } };
    expect(getKafkaVersion(kafka)).toBe('4.0.0');
  });

  it('falls back to the version the operator reports', () => {
    expect(getKafkaVersion({ spec: { kafka: {} }, status: { kafkaVersion: '4.1.0' } })).toBe(
      '4.1.0'
    );
  });

  it('names the operator default when neither is known', () => {
    expect(getKafkaVersion({})).toBe('Operator default');
  });
});

describe('summariseKafkaNodes', () => {
  it('counts nodes from the node pools, not from the Kafka spec', () => {
    const pools = [
      { spec: { replicas: 3, roles: ['controller'] } },
      { spec: { replicas: 5, roles: ['broker'] } },
    ];
    expect(summariseKafkaNodes({ spec: { kafka: {} } }, pools)).toEqual({
      nodes: 8,
      brokers: 5,
      controllers: 3,
      zookeeper: undefined,
    });
  });

  it('counts a node with both roles once', () => {
    const pools = [{ spec: { replicas: 3, roles: ['broker', 'controller'] } }];
    expect(summariseKafkaNodes({}, pools)).toMatchObject({ nodes: 3, brokers: 3, controllers: 3 });
  });

  it('uses the Kafka spec when there are no node pools', () => {
    const kafka = { spec: { kafka: { replicas: 3 }, zookeeper: { replicas: 3 } } };
    expect(summariseKafkaNodes(kafka, [])).toEqual({ nodes: 3, zookeeper: 3 });
  });

  it('leaves the node count undefined when nothing says', () => {
    expect(summariseKafkaNodes({ spec: { kafka: {} } }, []).nodes).toBeUndefined();
  });

  it('tolerates pools without a spec', () => {
    expect(summariseKafkaNodes({}, [{}]).nodes).toBe(0);
  });
});

describe('formatKafkaNodes', () => {
  it('shows the node count for KRaft clusters', () => {
    expect(formatKafkaNodes({ nodes: 6 })).toBe('6');
  });

  it('shows both counts for ZooKeeper clusters', () => {
    expect(formatKafkaNodes({ nodes: 3, zookeeper: 5 })).toBe('5 ZooKeeper / 3 Kafka');
  });

  it('shows a dash when the count is unknown', () => {
    expect(formatKafkaNodes({})).toBe('-');
  });
});

describe('getConnectorDesiredState', () => {
  it('defaults to running', () => {
    expect(getConnectorDesiredState({})).toBe('running');
    expect(getConnectorDesiredState({ spec: {} })).toBe('running');
  });

  it('reads spec.state', () => {
    expect(getConnectorDesiredState({ spec: { state: 'stopped' } })).toBe('stopped');
  });

  it('treats the deprecated pause flag as paused', () => {
    expect(getConnectorDesiredState({ spec: { pause: true } })).toBe('paused');
    expect(getConnectorDesiredState({ spec: { pause: false } })).toBe('running');
  });

  it('lets spec.state win over the pause flag', () => {
    expect(getConnectorDesiredState({ spec: { pause: true, state: 'running' } })).toBe('running');
  });
});

describe('user credentials Secret', () => {
  const user = (type?: string, secret?: string) => ({
    metadata: { name: 'alice' },
    spec: type ? { authentication: { type } } : {},
    status: secret ? { secret } : undefined,
  });

  it('exists for TLS and SCRAM users only', () => {
    expect(userHasCredentialsSecret(user('tls'))).toBe(true);
    expect(userHasCredentialsSecret(user('scram-sha-512'))).toBe(true);
    expect(userHasCredentialsSecret(user('tls-external'))).toBe(false);
    expect(userHasCredentialsSecret(user())).toBe(false);
  });

  it('takes its name from the status, which holds any operator prefix', () => {
    expect(userSecretName(user('tls', 'kafka-user-alice'))).toBe('kafka-user-alice');
  });

  it('falls back to the user name before the operator reports it', () => {
    expect(userSecretName(user('tls'))).toBe('alice');
  });
});

describe('warnings about the target Kafka cluster', () => {
  const kafka = (spec: object) => ({ metadata: { name: 'main', namespace: 'prod' }, spec });
  const operators = { topicOperator: {}, userOperator: {} };

  it('say when no Topic Operator manages the topics', () => {
    expect(topicTargetWarning(kafka({ entityOperator: operators }))).toBeUndefined();
    expect(topicTargetWarning(kafka({ entityOperator: { userOperator: {} } }))).toMatch(
      /runs no Topic Operator/
    );
    expect(topicTargetWarning(kafka({}))).toMatch(/runs no Topic Operator/);
  });

  it('say when no User Operator manages the users', () => {
    expect(userTargetWarning(kafka({ entityOperator: { topicOperator: {} } }), false)).toMatch(
      /runs no User Operator/
    );
  });

  it('say that ACL rules need authorization on the Kafka cluster', () => {
    const open = kafka({ entityOperator: operators, kafka: {} });
    const secured = kafka({
      entityOperator: operators,
      kafka: { authorization: { type: 'simple' } },
    });

    expect(userTargetWarning(open, true)).toMatch(/has no authorization/);
    expect(userTargetWarning(open, false)).toBeUndefined();
    expect(userTargetWarning(secured, true)).toBeUndefined();
  });

  it('say when the authorizer does not take ACL rules from the User Operator', () => {
    const withAuthorization = (authorization: object) =>
      kafka({ entityOperator: operators, kafka: { authorization } });

    expect(userTargetWarning(withAuthorization({ type: 'custom' }), true)).toMatch(
      /custom authorization, which does not take ACL rules/
    );
    expect(userTargetWarning(withAuthorization({ type: 'opa' }), true)).toMatch(/opa/);
    expect(userTargetWarning(withAuthorization({ type: 'keycloak' }), true)).toMatch(/keycloak/);
    expect(
      userTargetWarning(withAuthorization({ type: 'custom', supportsAdminApi: true }), true)
    ).toBeUndefined();
    expect(
      userTargetWarning(withAuthorization({ type: 'keycloak', delegateToKafkaAcls: true }), true)
    ).toBeUndefined();
    expect(userTargetWarning(withAuthorization({ type: 'custom' }), false)).toBeUndefined();
  });

  it('say when an operator watches another namespace', () => {
    const watching = (namespace: string) =>
      kafka({
        entityOperator: {
          topicOperator: { watchedNamespace: namespace },
          userOperator: { watchedNamespace: namespace },
        },
      });

    expect(topicTargetWarning(watching('apps'))).toMatch(
      /watches namespace "apps", so it ignores topics in "prod"/
    );
    expect(userTargetWarning(watching('apps'), false)).toMatch(
      /watches namespace "apps", so it ignores users in "prod"/
    );
    expect(topicTargetWarning(watching('prod'))).toBeUndefined();
    expect(userTargetWarning(watching('prod'), false)).toBeUndefined();
  });
});
