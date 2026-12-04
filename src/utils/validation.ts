/**
 * Checks for form fields. Each returns an error message, or undefined when
 * the value is valid.
 */

/** Kubernetes' DNS-1123 subdomain: labels of letters, digits and "-", joined by ".". */
const DNS_LABEL = '[a-z0-9]([-a-z0-9]*[a-z0-9])?';
const DNS_SUBDOMAIN = new RegExp(`^${DNS_LABEL}(\\.${DNS_LABEL})*$`);

/** Kubernetes resource name (DNS subdomain), with an optional shorter limit. */
export function validateResourceName(name: string, maxLength = 253): string | undefined {
  if (!name) return 'Required';
  if (name.length > maxLength) return `At most ${maxLength} characters`;
  if (!DNS_SUBDOMAIN.test(name)) {
    return 'Use lowercase letters, digits, "-" and ".". Start and end with a letter or digit, also around each "."';
  }
  return undefined;
}

export interface IntegerRule {
  required?: boolean;
  min?: number;
  max?: number;
}

/** Whole number typed in a text field. An empty value is valid unless required. */
export function validateInteger(value: string, rule: IntegerRule = {}): string | undefined {
  const text = value.trim();
  if (text === '') return rule.required ? 'Required' : undefined;
  if (!/^-?\d+$/.test(text)) return 'Must be a whole number';
  const n = Number(text);
  if (!Number.isSafeInteger(n)) return 'Number is too large';
  if (rule.min !== undefined && n < rule.min) return `Must be at least ${rule.min}`;
  if (rule.max !== undefined && n > rule.max) return `Must be at most ${rule.max}`;
  return undefined;
}

/** Number typed in a text field, decimals allowed. An empty value is valid. */
export function validateNumber(
  value: string,
  rule: { min?: number; exclusiveMin?: number } = {}
): string | undefined {
  const text = value.trim();
  if (text === '') return undefined;
  if (!/^-?\d+(\.\d+)?$/.test(text)) return 'Must be a number';
  const n = Number(text);
  if (rule.min !== undefined && n < rule.min) return `Must be at least ${rule.min}`;
  if (rule.exclusiveMin !== undefined && n <= rule.exclusiveMin) {
    return `Must be more than ${rule.exclusiveMin}`;
  }
  return undefined;
}

/** Drops the entries with no error, so an empty result means a valid form. */
export function onlyErrors<K extends string>(
  errors: Partial<Record<K, string | undefined>>
): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {};
  for (const key of Object.keys(errors) as K[]) {
    const message = errors[key];
    if (message) result[key] = message;
  }
  return result;
}
