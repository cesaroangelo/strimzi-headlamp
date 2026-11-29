import { onlyErrors, validateInteger, validateResourceName } from './validation';

describe('validateResourceName', () => {
  it('accepts valid names', () => {
    expect(validateResourceName('orders')).toBeUndefined();
    expect(validateResourceName('orders.v2-eu')).toBeUndefined();
    expect(validateResourceName('0a')).toBeUndefined();
  });

  it('requires a value', () => {
    expect(validateResourceName('')).toBe('Required');
  });

  it.each(['Orders', 'my_topic', '-orders', 'orders-', 'a b', '.orders'])('rejects %s', name => {
    expect(validateResourceName(name)).toMatch(/lowercase/);
  });

  it('enforces the length limit', () => {
    expect(validateResourceName('a'.repeat(253))).toBeUndefined();
    expect(validateResourceName('a'.repeat(254))).toBe('At most 253 characters');
    expect(validateResourceName('a'.repeat(65), 64)).toBe('At most 64 characters');
  });
});

describe('validateInteger', () => {
  it('accepts an empty value unless required', () => {
    expect(validateInteger('')).toBeUndefined();
    expect(validateInteger('  ')).toBeUndefined();
    expect(validateInteger('', { required: true })).toBe('Required');
  });

  it('accepts whole numbers, with surrounding spaces', () => {
    expect(validateInteger('12')).toBeUndefined();
    expect(validateInteger(' 12 ')).toBeUndefined();
    expect(validateInteger('-1', { min: -1 })).toBeUndefined();
  });

  it.each(['1.5', 'abc', '1e3', '--1', '3 partitions'])('rejects %s', value => {
    expect(validateInteger(value)).toBe('Must be a whole number');
  });

  it('enforces the range', () => {
    expect(validateInteger('0', { min: 1 })).toBe('Must be at least 1');
    expect(validateInteger('4', { max: 3 })).toBe('Must be at most 3');
    expect(validateInteger('3', { min: 1, max: 3 })).toBeUndefined();
  });

  it('rejects numbers too large to be exact', () => {
    expect(validateInteger('99999999999999999999')).toBe('Number is too large');
  });
});

describe('onlyErrors', () => {
  it('keeps only the fields with a message', () => {
    expect(onlyErrors({ a: 'bad', b: undefined, c: '' })).toEqual({ a: 'bad' });
  });
});
