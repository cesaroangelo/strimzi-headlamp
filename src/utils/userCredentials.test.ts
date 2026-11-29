import { decodeUserCredentials } from './userCredentials';

const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

describe('decodeUserCredentials', () => {
  it('reads the password of a SCRAM user', () => {
    expect(decodeUserCredentials({ password: b64('s3cret') }, 'scram-sha-512')).toEqual({
      kind: 'password',
      value: 's3cret',
    });
  });

  it('decodes non-ASCII passwords correctly', () => {
    expect(decodeUserCredentials({ password: b64('pässwörd€') }, 'scram-sha-512').value).toBe(
      'pässwörd€'
    );
  });

  it('reads the certificate and key of a TLS user', () => {
    const credentials = decodeUserCredentials(
      { 'user.crt': b64('CERT'), 'user.key': b64('KEY') },
      'tls'
    );
    expect(credentials).toEqual({
      kind: 'certificate',
      value: 'Certificate:\nCERT\n\nPrivate Key:\nKEY',
    });
  });

  it('fails clearly when the Secret is not filled in yet', () => {
    expect(() => decodeUserCredentials({}, 'scram-sha-512')).toThrow('no password yet');
    expect(() => decodeUserCredentials({ 'user.crt': b64('CERT') }, 'tls')).toThrow(
      'no certificate yet'
    );
    expect(() => decodeUserCredentials(undefined, 'tls')).toThrow('no certificate yet');
  });

  it('fails for authentication types without a Secret', () => {
    expect(() => decodeUserCredentials({}, 'tls-external')).toThrow('have no Secret');
    expect(() => decodeUserCredentials({}, '')).toThrow('"no" authentication');
  });
});
