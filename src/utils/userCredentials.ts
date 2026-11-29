/** What the credentials dialog shows for a KafkaUser. */
export interface UserCredentials {
  kind: 'password' | 'certificate';
  value: string;
}

function decode(base64: string | undefined): string {
  if (!base64) return '';
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Reads a user's credentials from the Secret the User Operator creates.
 * `data` is the Secret's `data` map, with base64 values.
 *
 * @throws If the Secret has no credentials for the authentication type.
 */
export function decodeUserCredentials(
  data: Record<string, string> | undefined,
  authenticationType: string
): UserCredentials {
  if (authenticationType === 'scram-sha-512') {
    const password = decode(data?.password);
    if (!password) throw new Error('The Secret has no password yet.');
    return { kind: 'password', value: password };
  }
  if (authenticationType === 'tls') {
    const cert = decode(data?.['user.crt']);
    const key = decode(data?.['user.key']);
    if (!cert || !key) throw new Error('The Secret has no certificate yet.');
    return { kind: 'certificate', value: `Certificate:\n${cert}\n\nPrivate Key:\n${key}` };
  }
  throw new Error(`Users with "${authenticationType || 'no'}" authentication have no Secret.`);
}
