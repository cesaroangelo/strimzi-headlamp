/**
 * Form logic for creating and editing a KafkaUser, kept apart from the
 * dialog so it can be tested on its own.
 */
import type { NewResource } from './strimziApi';
import { validateInteger, validateNumber, validateResourceName } from './validation';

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

/** An ACL rule as it is stored on a KafkaUser. */
export interface AclRule {
  /** `allow` when left out. */
  type?: 'allow' | 'deny';
  resource: { type: string; name?: string; patternType?: string };
  operations?: string[];
  /** Single operation: the older form, only in `v1beta2`. */
  operation?: string;
  /** `*` when left out. */
  host?: string;
  [key: string]: unknown;
}

/** One ACL rule in the form. */
export interface UserFormAcl {
  type: 'allow' | 'deny';
  resource: {
    /** One of ACL_RESOURCE_TYPES, or whatever an existing rule holds. */
    type: string;
    /** Resource name, or `*` for all. Not used for the `cluster` type. */
    name: string;
    patternType: string;
  };
  operations: string[];
  /** Host the rule applies to, or `*` for any. */
  host: string;
  /**
   * The rule as it is on the user, when editing. An untouched rule is sent
   * back exactly as it was, with any field the form does not show.
   */
  original?: AclRule;
}

/** Quotas as typed in the form. Empty means not set. */
export interface UserFormQuotas {
  producerByteRate: string;
  consumerByteRate: string;
  requestPercentage: string;
  controllerMutationRate: string;
}

const QUOTA_KEYS = [
  'producerByteRate',
  'consumerByteRate',
  'requestPercentage',
  'controllerMutationRate',
] as const;

export interface UserFormData {
  name: string;
  /** Kubernetes cluster to create the user on. */
  k8sCluster: string;
  namespace: string;
  /** Kafka cluster (`strimzi.io/cluster` label). */
  cluster: string;
  /** `tls` or `scram-sha-512` for a new user; whatever the user has when editing. */
  authenticationType: string;
  authorizationType: 'simple' | 'none';
  acls: UserFormAcl[];
  quotas: UserFormQuotas;
}

export interface UserFormErrors {
  name?: string;
  namespace?: string;
  cluster?: string;
  /** One entry per ACL rule; undefined when the rule is valid. */
  acls?: Array<{ name?: string; operations?: string } | undefined>;
  quotas?: Partial<Record<keyof UserFormQuotas, string>>;
}

/** The parts of a KafkaUser the form reads. */
export interface UserLike {
  metadata: { name: string; namespace?: string; labels?: Record<string, string> };
  spec?: {
    authentication?: { type?: string };
    authorization?: { type?: string; acls?: AclRule[] };
    quotas?: Partial<Record<keyof UserFormQuotas, number>>;
  };
}

const NO_QUOTAS: UserFormQuotas = {
  producerByteRate: '',
  consumerByteRate: '',
  requestPercentage: '',
  controllerMutationRate: '',
};

export function emptyUserForm(target: Partial<UserFormData> = {}): UserFormData {
  return {
    name: '',
    k8sCluster: '',
    namespace: '',
    cluster: '',
    authenticationType: 'scram-sha-512',
    authorizationType: 'simple',
    acls: [],
    quotas: { ...NO_QUOTAS },
    ...target,
  };
}

export function newAcl(): UserFormAcl {
  return {
    type: 'allow',
    resource: { type: 'topic', name: '*', patternType: 'literal' },
    operations: ['Read'],
    host: '*',
  };
}

function ruleToForm(rule: AclRule): UserFormAcl {
  return {
    type: rule.type ?? 'allow',
    resource: {
      type: rule.resource.type,
      name: rule.resource.name ?? '',
      patternType: rule.resource.patternType ?? 'literal',
    },
    operations: rule.operations ?? (rule.operation ? [rule.operation] : []),
    host: rule.host ?? '*',
    original: rule,
  };
}

/** Fills the form from an existing user. */
export function userToForm(user: UserLike, k8sCluster = ''): UserFormData {
  const quotas = user.spec?.quotas ?? {};
  return {
    name: user.metadata.name,
    k8sCluster,
    namespace: user.metadata.namespace ?? '',
    cluster: user.metadata.labels?.['strimzi.io/cluster'] ?? '',
    authenticationType: user.spec?.authentication?.type ?? '',
    authorizationType: user.spec?.authorization ? 'simple' : 'none',
    acls: (user.spec?.authorization?.acls ?? []).map(ruleToForm),
    quotas: {
      producerByteRate: String(quotas.producerByteRate ?? ''),
      consumerByteRate: String(quotas.consumerByteRate ?? ''),
      requestPercentage: String(quotas.requestPercentage ?? ''),
      controllerMutationRate: String(quotas.controllerMutationRate ?? ''),
    },
  };
}

/**
 * Validates the form. Pass `original` when editing: the name, namespace,
 * Kafka cluster and authentication cannot change, so they are not checked.
 */
export function validateUserForm(form: UserFormData, original?: UserLike): UserFormErrors {
  const errors: UserFormErrors = {};

  if (!original) {
    const name = validateResourceName(
      form.name,
      form.authenticationType === 'tls' ? TLS_USER_NAME_MAX : undefined
    );
    if (name) errors.name = name;
    if (!form.namespace) errors.namespace = 'Required';
    if (!form.cluster) errors.cluster = 'Required';
  }

  if (form.authorizationType === 'simple') {
    const acls = form.acls.map(acl => {
      const rule: { name?: string; operations?: string } = {};
      if (acl.resource.type !== 'cluster' && !acl.resource.name.trim()) rule.name = 'Required';
      if (acl.operations.length === 0) rule.operations = 'Pick at least one operation';
      return Object.keys(rule).length > 0 ? rule : undefined;
    });
    if (acls.some(Boolean)) errors.acls = acls;
  }

  // Strimzi accepts 0, but Kafka refuses a quota that is not above 0.
  const quotas: NonNullable<UserFormErrors['quotas']> = {};
  for (const key of ['producerByteRate', 'consumerByteRate', 'requestPercentage'] as const) {
    const message = validateInteger(form.quotas[key], { min: 1 });
    if (message) quotas[key] = message;
  }
  const mutationRate = validateNumber(form.quotas.controllerMutationRate, { exclusiveMin: 0 });
  if (mutationRate) quotas.controllerMutationRate = mutationRate;
  if (Object.keys(quotas).length > 0) errors.quotas = quotas;

  return errors;
}

export function hasUserFormErrors(errors: UserFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * A rule with its defaults filled in and its operations in one form, so two
 * rules that mean the same compare equal.
 */
function canonical(rule: AclRule): unknown {
  const { type, resource, operations, operation, host, ...extra } = rule;
  const isCluster = resource.type === 'cluster';
  return {
    type: type ?? 'allow',
    resource: isCluster
      ? { type: 'cluster' }
      : {
          type: resource.type,
          name: resource.name ?? '',
          patternType: resource.patternType ?? 'literal',
        },
    operations: operations ?? (operation ? [operation] : []),
    host: host ?? '*',
    extra,
  };
}

const sameRule = (a: AclRule, b: AclRule) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Builds the stored form of one rule. */
function buildRule(acl: UserFormAcl): AclRule {
  // Start from the stored rule, to keep fields the form does not show. The
  // single `operation` goes: a rule cannot have both it and `operations`.
  const { operation, ...kept } = acl.original ?? ({} as Partial<AclRule>);
  void operation;
  const rule: AclRule = {
    ...kept,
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
  };
  // `allow` is the default: write it only where the stored rule already did.
  if (acl.type === 'deny' || kept.type !== undefined) rule.type = acl.type;
  else delete rule.type;

  // An untouched rule goes back exactly as it was.
  return acl.original && sameRule(acl.original, rule) ? acl.original : rule;
}

function buildQuotas(form: UserFormData): Partial<Record<keyof UserFormQuotas, number>> {
  const quotas: Partial<Record<keyof UserFormQuotas, number>> = {};
  for (const key of QUOTA_KEYS) {
    const text = form.quotas[key].trim();
    if (text !== '') quotas[key] = Number(text);
  }
  return quotas;
}

/** Builds the KafkaUser to create. */
export function buildUserResource(form: UserFormData): NewResource {
  const spec: Record<string, unknown> = {
    authentication: { type: form.authenticationType },
  };

  if (form.authorizationType === 'simple') {
    spec.authorization = { type: 'simple', acls: form.acls.map(buildRule) };
  }

  const quotas = buildQuotas(form);
  if (Object.keys(quotas).length > 0) spec.quotas = quotas;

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

export interface UserPatch {
  spec: {
    authorization?: { type?: string; acls?: AclRule[] } | null;
    quotas?: Partial<Record<keyof UserFormQuotas, number | null>> | null;
  };
}

/**
 * Builds a JSON merge patch with only what the user changed. A merge patch
 * replaces a list as a whole, so the ACL rules are sent only when at least
 * one of them changed. Returns null when nothing changed.
 */
export function buildUserPatch(original: UserLike, form: UserFormData): UserPatch | null {
  const spec: UserPatch['spec'] = {};
  const storedAuthorization = original.spec?.authorization;

  if (form.authorizationType === 'none') {
    if (storedAuthorization) spec.authorization = null;
  } else {
    const stored = storedAuthorization?.acls ?? [];
    const acls = form.acls.map(buildRule);
    const changed =
      acls.length !== stored.length || acls.some((rule, index) => !sameRule(rule, stored[index]));
    if (!storedAuthorization) spec.authorization = { type: 'simple', acls };
    else if (changed) spec.authorization = { acls };
  }

  const before = original.spec?.quotas ?? {};
  const after = buildQuotas(form);
  const quotas: Partial<Record<keyof UserFormQuotas, number | null>> = {};
  for (const key of QUOTA_KEYS) {
    if (after[key] !== before[key]) quotas[key] = after[key] ?? null;
  }
  if (Object.keys(quotas).length > 0) {
    // Removing the last quota removes the section, not just its fields.
    spec.quotas = Object.keys(after).length === 0 ? null : quotas;
  }

  return Object.keys(spec).length > 0 ? { spec } : null;
}
