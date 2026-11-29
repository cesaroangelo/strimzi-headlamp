/**
 * Form logic for creating a KafkaUser, kept apart from the dialog so it can
 * be tested on its own.
 */
import type { NewResource } from './strimziApi';
import { validateResourceName } from './validation';

export const ACL_RESOURCE_TYPES = ['topic', 'group', 'cluster', 'transactionalId'] as const;
export type AclResourceType = (typeof ACL_RESOURCE_TYPES)[number];

export const ACL_PATTERN_TYPES = ['literal', 'prefix'] as const;
export type AclPatternType = (typeof ACL_PATTERN_TYPES)[number];

/** Operations Strimzi accepts in an ACL rule. */
export const ACL_OPERATIONS = [
  'Read',
  'Write',
  'Create',
  'Delete',
  'Alter',
  'Describe',
  'ClusterAction',
  'AlterConfigs',
  'DescribeConfigs',
  'IdempotentWrite',
  'All',
] as const;

/** A TLS user name becomes the certificate's common name, which is limited to 64 characters. */
const TLS_USER_NAME_MAX = 64;

/** One ACL rule in the form. */
export interface UserFormAcl {
  resource: {
    type: AclResourceType;
    /** Resource name, or `*` for all. Not used for the `cluster` type. */
    name: string;
    patternType: AclPatternType;
  };
  operations: string[];
  /** Host the rule applies to, or `*` for any. */
  host: string;
}

export interface UserFormData {
  name: string;
  /** Kubernetes cluster to create the user on. */
  k8sCluster: string;
  namespace: string;
  /** Kafka cluster (`strimzi.io/cluster` label). */
  cluster: string;
  authenticationType: 'tls' | 'scram-sha-512';
  authorizationType: 'simple' | 'none';
  acls: UserFormAcl[];
}

export interface UserFormErrors {
  name?: string;
  namespace?: string;
  cluster?: string;
  /** One entry per ACL rule; undefined when the rule is valid. */
  acls?: Array<{ name?: string; operations?: string } | undefined>;
}

export function emptyUserForm(target: Partial<UserFormData> = {}): UserFormData {
  return {
    name: '',
    k8sCluster: '',
    namespace: '',
    cluster: '',
    authenticationType: 'scram-sha-512',
    authorizationType: 'simple',
    acls: [],
    ...target,
  };
}

export function newAcl(): UserFormAcl {
  return {
    resource: { type: 'topic', name: '*', patternType: 'literal' },
    operations: ['Read'],
    host: '*',
  };
}

export function validateUserForm(form: UserFormData): UserFormErrors {
  const errors: UserFormErrors = {};

  const name = validateResourceName(
    form.name,
    form.authenticationType === 'tls' ? TLS_USER_NAME_MAX : undefined
  );
  if (name) errors.name = name;
  if (!form.namespace) errors.namespace = 'Required';
  if (!form.cluster) errors.cluster = 'Required';

  if (form.authorizationType === 'simple') {
    const acls = form.acls.map(acl => {
      const rule: { name?: string; operations?: string } = {};
      if (acl.resource.type !== 'cluster' && !acl.resource.name.trim()) rule.name = 'Required';
      if (acl.operations.length === 0) rule.operations = 'Pick at least one operation';
      return Object.keys(rule).length > 0 ? rule : undefined;
    });
    if (acls.some(Boolean)) errors.acls = acls;
  }
  return errors;
}

export function hasUserFormErrors(errors: UserFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Builds the KafkaUser to create. */
export function buildUserResource(form: UserFormData): NewResource {
  const spec: Record<string, unknown> = {
    authentication: { type: form.authenticationType },
  };

  if (form.authorizationType === 'simple') {
    spec.authorization = {
      type: 'simple',
      acls: form.acls.map(acl => ({
        // The cluster resource has no name or pattern type.
        resource:
          acl.resource.type === 'cluster'
            ? { type: 'cluster' }
            : {
                type: acl.resource.type,
                name: acl.resource.name.trim(),
                patternType: acl.resource.patternType,
              },
        operations: acl.operations,
        host: acl.host.trim() || '*',
      })),
    };
  }

  return {
    kind: 'KafkaUser',
    metadata: {
      name: form.name,
      namespace: form.namespace,
      labels: { 'strimzi.io/cluster': form.cluster },
    },
    spec,
  };
}
