import { isSecretLike, isSecretLikeKey } from './secretKeys';

describe('isSecretLikeKey', () => {
  it.each([
    'database.password',
    'connection.password',
    'aws.secret.access.key',
    'aws.access.key.id',
    'oauth.token',
    'auth.bearer.token',
    'consumer.client.secret',
    'kafka.credential',
    'apiKey',
    'api_key',
    'api-key',
    'privateKey',
    'private-key',
    'signing.key',
    'sasl.jaas.config',
    'producer.override.sasl.jaas.config',
    'ssl.keystore.key',
  ])('flags %s as secret-like', key => {
    expect(isSecretLikeKey(key)).toBe(true);
  });

  it.each([
    'database.hostname',
    'database.dbname',
    'topic.prefix',
    'topics',
    's3.bucket.name',
    'transforms',
    'tasks.max',
    'connector.class',
  ])('does not flag %s', key => {
    expect(isSecretLikeKey(key)).toBe(false);
  });
});

describe('isSecretLike', () => {
  it.each([
    ['connection.url', 'mongodb://app:s3cret@mongo:27017/db'],
    ['connection.url', 'jdbc:postgresql://db:5432/app?user=app&password=s3cret'],
    ['database.url', 'jdbc:sqlserver://db;user=app;Password=s3cret'],
    ['database.password', 's3cret'],
  ])('masks %s = %s', (key, value) => {
    expect(isSecretLike(key, value)).toBe(true);
  });

  it.each([
    ['connection.url', 'jdbc:postgresql://db:5432/app'],
    ['connection.url', 'mongodb://mongo:27017/db'],
    ['topics', 'orders,payments'],
    // References to a Secret hold no secret.
    ['database.password', '${secrets:prod/db:password}'],
    ['sasl.jaas.config', '${file:/opt/kafka/external/jaas.properties:config}'],
  ])('shows %s = %s', (key, value) => {
    expect(isSecretLike(key, value)).toBe(false);
  });
});
