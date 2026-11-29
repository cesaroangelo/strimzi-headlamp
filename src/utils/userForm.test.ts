import {
  buildUserResource,
  emptyUserForm,
  hasUserFormErrors,
  newAcl,
  validateUserForm,
  type UserFormAcl,
} from './userForm';

const target = { k8sCluster: 'east', namespace: 'prod', cluster: 'orders-kafka' };
const valid = emptyUserForm({ ...target, name: 'alice' });

const acl = (part: Partial<UserFormAcl> = {}): UserFormAcl => ({ ...newAcl(), ...part });

describe('validateUserForm', () => {
  it('accepts a name and a target', () => {
    const errors = validateUserForm(valid);
    expect(errors).toEqual({});
    expect(hasUserFormErrors(errors)).toBe(false);
  });

  it('requires name, namespace and Kafka cluster', () => {
    const errors = validateUserForm(emptyUserForm());
    expect(errors).toEqual({ name: 'Required', namespace: 'Required', cluster: 'Required' });
    expect(hasUserFormErrors(errors)).toBe(true);
  });

  it('limits TLS user names to 64 characters', () => {
    const name = 'a'.repeat(65);
    expect(validateUserForm({ ...valid, name }).name).toBeUndefined();
    expect(validateUserForm({ ...valid, name, authenticationType: 'tls' }).name).toBe(
      'At most 64 characters'
    );
  });

  it('requires a resource name and an operation in each ACL rule', () => {
    const errors = validateUserForm({
      ...valid,
      acls: [
        acl(),
        acl({ resource: { type: 'topic', name: ' ', patternType: 'literal' }, operations: [] }),
      ],
    });
    expect(errors.acls).toEqual([
      undefined,
      { name: 'Required', operations: 'Pick at least one operation' },
    ]);
  });

  it('does not ask for a resource name on the cluster resource', () => {
    const rule = acl({ resource: { type: 'cluster', name: '', patternType: 'literal' } });
    expect(validateUserForm({ ...valid, acls: [rule] })).toEqual({});
  });

  it('ignores ACL rules when authorization is off', () => {
    const errors = validateUserForm({
      ...valid,
      authorizationType: 'none',
      acls: [acl({ operations: [] })],
    });
    expect(errors).toEqual({});
  });
});

describe('buildUserResource', () => {
  it('builds a user with its cluster label and authentication', () => {
    expect(buildUserResource({ ...valid, authorizationType: 'none' })).toEqual({
      kind: 'KafkaUser',
      metadata: {
        name: 'alice',
        namespace: 'prod',
        labels: { 'strimzi.io/cluster': 'orders-kafka' },
      },
      spec: { authentication: { type: 'scram-sha-512' } },
    });
  });

  it('adds simple authorization with the ACL rules', () => {
    const resource = buildUserResource({
      ...valid,
      acls: [
        acl({
          resource: { type: 'topic', name: ' orders ', patternType: 'prefix' },
          operations: ['Read', 'Describe'],
          host: '',
        }),
      ],
    });
    expect((resource.spec as { authorization: unknown }).authorization).toEqual({
      type: 'simple',
      acls: [
        {
          resource: { type: 'topic', name: 'orders', patternType: 'prefix' },
          operations: ['Read', 'Describe'],
          host: '*',
        },
      ],
    });
  });

  it('sends only the type for the cluster resource', () => {
    const resource = buildUserResource({
      ...valid,
      acls: [acl({ resource: { type: 'cluster', name: '*', patternType: 'literal' } })],
    });
    const { acls } = (resource.spec as { authorization: { acls: Array<{ resource: unknown }> } })
      .authorization;
    expect(acls[0].resource).toEqual({ type: 'cluster' });
  });

  it('keeps an empty ACL list, which grants nothing', () => {
    const resource = buildUserResource(valid);
    expect((resource.spec as { authorization: unknown }).authorization).toEqual({
      type: 'simple',
      acls: [],
    });
  });
});
