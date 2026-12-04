import { onlyErrors, validateInteger, validateNumber, validateResourceName } from './validation';

describe('validateResourceName', () => {
  it('accepts valid names', () => {
    expect(validateResourceName('orders')).toBeUndefined();
    expect(validateResourceName('orders.v2-eu')).toBeUndefined();
    expect(validateResourceName('0a')).toBeUndefined();
  });

  it('requires a value', () => {
    expect(validateResourceName('')).toBe('Required');
  });

  it.each(['Orders', 'my_topic', '-orders', 'orders-', 'a b', '.orders', 'a..b', 'a.-b', 'a-.b'])(
    'rejects %s',
    name => {
      expect(validateResourceName(name)).toMatch(/lowercase/);
    }
  );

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

describe('validateNumber', () => {
  it('accepts whole and decimal numbers, and an empty value', () => {
    expect(validateNumber('')).toBeUndefined();
    expect(validateNumber('3')).toBeUndefined();
    expect(validateNumber('0.25')).toBeUndefined();
  });

  it.each(['abc', '1e3', '1.', '.5', '1,5'])('rejects %s', value => {
    expect(validateNumber(value)).toBe('Must be a number');
  });

  it('enforces an inclusive or exclusive minimum', () => {
    expect(validateNumber('0', { min: 0 })).toBeUndefined();
    expect(validateNumber('-0.1', { min: 0 })).toBe('Must be at least 0');
    expect(validateNumber('0', { exclusiveMin: 0 })).toBe('Must be more than 0');
    expect(validateNumber('0.01', { exclusiveMin: 0 })).toBeUndefined();
  });
});

describe('onlyErrors', () => {
  it('keeps only the fields with a message', () => {
    expect(onlyErrors({ a: 'bad', b: undefined, c: '' })).toEqual({ a: 'bad' });
  });
});
