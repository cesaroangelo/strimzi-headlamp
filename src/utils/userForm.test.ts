import {
  buildUserPatch,
  buildUserResource,
  emptyUserForm,
  hasUserFormErrors,
  newAcl,
  userToForm,
  validateUserForm,
  type UserFormAcl,
  type UserLike,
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

describe('quotas', () => {
  it('accepts empty quotas and whole numbers from one', () => {
    expect(validateUserForm(valid)).toEqual({});
    const quotas = { ...valid.quotas, producerByteRate: '1', requestPercentage: '50' };
    expect(validateUserForm({ ...valid, quotas })).toEqual({});
  });

  it('rejects zero, negative and non-numeric quotas, which Kafka refuses', () => {
    const quotas = {
      producerByteRate: '0',
      consumerByteRate: '1.5',
      requestPercentage: 'half',
      controllerMutationRate: '0',
    };
    expect(validateUserForm({ ...valid, quotas }).quotas).toEqual({
      producerByteRate: 'Must be at least 1',
      consumerByteRate: 'Must be a whole number',
      requestPercentage: 'Must be a whole number',
      controllerMutationRate: 'Must be more than 0',
    });
  });

  it('allows a decimal controller mutation rate', () => {
    const quotas = { ...valid.quotas, controllerMutationRate: '0.5' };
    expect(validateUserForm({ ...valid, quotas })).toEqual({});
  });

  it('writes only the quotas that are set, as numbers', () => {
    const quotas = { ...valid.quotas, producerByteRate: '1048576', controllerMutationRate: '2.5' };
    const resource = buildUserResource({ ...valid, authorizationType: 'none', quotas });
    expect((resource.spec as { quotas: unknown }).quotas).toEqual({
      producerByteRate: 1048576,
      controllerMutationRate: 2.5,
    });
  });

  it('leaves the quotas section out when none is set', () => {
    const resource = buildUserResource({ ...valid, authorizationType: 'none' });
    expect(resource.spec).not.toHaveProperty('quotas');
  });
});

describe('deny rules', () => {
  it('writes the type only for a deny rule', () => {
    const resource = buildUserResource({ ...valid, acls: [acl(), acl({ type: 'deny' })] });
    const { acls } = (resource.spec as { authorization: { acls: Array<{ type?: string }> } })
      .authorization;
    expect(acls[0]).not.toHaveProperty('type');
    expect(acls[1].type).toBe('deny');
  });
});

const stored: UserLike = {
  metadata: { name: 'alice', namespace: 'prod', labels: { 'strimzi.io/cluster': 'orders-kafka' } },
  spec: {
    authentication: { type: 'tls-external' },
    authorization: {
      type: 'simple',
      acls: [
        // No host, no pattern type, no rule type: all defaults.
        { resource: { type: 'topic', name: 'orders' }, operations: ['Read', 'Describe'] },
        // A deny rule on the cluster, with a field the form does not show.
        { type: 'deny', resource: { type: 'cluster' }, operations: ['Alter'], note: 'audit-42' },
        // The older single-operation form.
        { resource: { type: 'group', name: 'app', patternType: 'prefix' }, operation: 'Read' },
      ],
    },
    quotas: { producerByteRate: 1048576, requestPercentage: 20 },
  },
};

describe('userToForm', () => {
  const form = userToForm(stored, 'east');

  it('reads the fixed parts of the user', () => {
    expect(form).toMatchObject({
      name: 'alice',
      ...target,
      authenticationType: 'tls-external',
      authorizationType: 'simple',
    });
  });

  it('fills the defaults a rule leaves out', () => {
    expect(form.acls[0]).toMatchObject({
      type: 'allow',
      resource: { type: 'topic', name: 'orders', patternType: 'literal' },
      operations: ['Read', 'Describe'],
      host: '*',
    });
  });

  it('reads a deny rule and the older single operation', () => {
    expect(form.acls[1].type).toBe('deny');
    expect(form.acls[2].operations).toEqual(['Read']);
  });

  it('reads the quotas, leaving unset ones empty', () => {
    expect(form.quotas).toEqual({
      producerByteRate: '1048576',
      consumerByteRate: '',
      requestPercentage: '20',
      controllerMutationRate: '',
    });
  });

  it('reads a user without authentication or authorization', () => {
    const bare = userToForm({ metadata: { name: 'bare' } });
    expect(bare.authenticationType).toBe('');
    expect(bare.authorizationType).toBe('none');
    expect(bare.acls).toEqual([]);
  });

  it('is valid as loaded, whatever the name and cluster label', () => {
    const odd: UserLike = { metadata: { name: 'Odd_Name' }, spec: stored.spec };
    expect(validateUserForm(userToForm(odd), odd)).toEqual({});
  });
});

describe('buildUserPatch', () => {
  const form = userToForm(stored, 'east');
  const storedAcls = stored.spec!.authorization!.acls!;

  it('returns null when nothing changed', () => {
    expect(buildUserPatch(stored, form)).toBeNull();
  });

  it('sends untouched rules exactly as stored, next to a changed one', () => {
    const acls = form.acls.map((rule, index) =>
      index === 0 ? { ...rule, operations: ['Read', 'Describe', 'Write'] } : rule
    );
    const patch = buildUserPatch(stored, { ...form, acls });

    const sent = patch!.spec.authorization!.acls!;
    expect(sent[0]).toEqual({
      resource: { type: 'topic', name: 'orders', patternType: 'literal' },
      operations: ['Read', 'Describe', 'Write'],
      host: '*',
    });
    // Same objects: the deny rule keeps its extra field, the old rule its single operation.
    expect(sent[1]).toBe(storedAcls[1]);
    expect(sent[2]).toBe(storedAcls[2]);
  });

  it('does not repeat the authorization type when only the rules change', () => {
    const patch = buildUserPatch(stored, { ...form, acls: form.acls.slice(0, 2) });
    expect(patch!.spec.authorization).not.toHaveProperty('type');
    expect(patch!.spec.authorization!.acls).toHaveLength(2);
  });

  it('moves a changed single-operation rule to the list form', () => {
    const acls = form.acls.map((rule, index) =>
      index === 2 ? { ...rule, operations: ['Read', 'Describe'] } : rule
    );
    const sent = buildUserPatch(stored, { ...form, acls })!.spec.authorization!.acls![2];
    expect(sent.operations).toEqual(['Read', 'Describe']);
    expect(sent).not.toHaveProperty('operation');
  });

  it('keeps the extra field of a rule that changes', () => {
    const acls = form.acls.map((rule, index) =>
      index === 1 ? { ...rule, host: '10.0.0.1' } : rule
    );
    const sent = buildUserPatch(stored, { ...form, acls })!.spec.authorization!.acls![1];
    expect(sent).toMatchObject({ type: 'deny', host: '10.0.0.1', note: 'audit-42' });
  });

  it('removes the authorization with null', () => {
    expect(buildUserPatch(stored, { ...form, authorizationType: 'none' })).toEqual({
      spec: { authorization: null },
    });
  });

  it('adds authorization, with its type, to a user that had none', () => {
    const bare: UserLike = { metadata: { name: 'bare' }, spec: {} };
    const patch = buildUserPatch(bare, {
      ...userToForm(bare),
      authorizationType: 'simple',
      acls: [acl()],
    });
    expect(patch).toEqual({
      spec: {
        authorization: {
          type: 'simple',
          acls: [
            {
              resource: { type: 'topic', name: '*', patternType: 'literal' },
              operations: ['Read'],
              host: '*',
            },
          ],
        },
      },
    });
  });

  it('patches only the quotas that changed, and clears one with null', () => {
    const quotas = { ...form.quotas, producerByteRate: '2097152', requestPercentage: '' };
    expect(buildUserPatch(stored, { ...form, quotas })).toEqual({
      spec: { quotas: { producerByteRate: 2097152, requestPercentage: null } },
    });
  });

  it('removes the quotas section when the last quota is cleared', () => {
    const quotas = { ...form.quotas, producerByteRate: '', requestPercentage: '' };
    expect(buildUserPatch(stored, { ...form, quotas })).toEqual({ spec: { quotas: null } });
  });
});
