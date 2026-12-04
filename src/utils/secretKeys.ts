/**
 * Connector configurations frequently inline credentials (DB passwords,
 * cloud access keys, OAuth tokens, …). Strimzi recommends pulling them
 * from `Secret`s via `${secrets:...}`, but plenty of `KafkaConnector`
 * resources in the wild still ship the raw values in `spec.config`.
 *
 * `isSecretLike` returns `true` for config entries that look like they
 * could carry one of those raw secrets, so the UI can mask the value by
 * default and require an explicit reveal step. The patterns are
 * deliberately permissive: a false positive (an extra masked field) is
 * a harmless inconvenience, while a false negative (a leaked password)
 * is the bug we're trying to prevent.
 */
const SECRET_KEY_PATTERNS: RegExp[] = [
  /password/i,
  /passwd/i,
  /secret/i,
  /token/i,
  /credential/i,
  /api[._-]?key/i,
  /access[._-]?key/i,
  /private[._-]?key/i,
  /signing[._-]?key/i,
  /keystore[._-]?key/i,
  // `sasl.jaas.config` holds the login module line, password included.
  /jaas/i,
  /\bauth\b/i,
];

/** Credentials inside a value, whatever its key, such as a connection URL. */
const SECRET_VALUE_PATTERNS: RegExp[] = [
  // scheme://user:password@host
  /\/\/[^/\s@]*:[^/\s@]*@/,
  // password=... in a JDBC URL or a JAAS line
  /passw(or)?d\s*=/i,
];

/** A value made only of config provider references, such as `${secrets:ns/db:password}`. */
const REFERENCES_ONLY = /^(\s*\$\{[^}]*\}\s*)+$/;

export function isSecretLikeKey(key: string): boolean {
  return SECRET_KEY_PATTERNS.some(re => re.test(key));
}

/**
 * True if the value of a config entry should be masked. A reference to a
 * Secret is not a secret, so it is shown even under a key such as `password`.
 */
export function isSecretLike(key: string, value: string): boolean {
  if (REFERENCES_ONLY.test(value)) return false;
  return isSecretLikeKey(key) || SECRET_VALUE_PATTERNS.some(re => re.test(value));
}
