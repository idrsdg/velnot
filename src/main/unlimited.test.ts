import { describe, it, expect } from 'vitest';
import { isUnlimitedEmail } from './unlimited';

describe('isUnlimitedEmail', () => {
  it('rejects empty and unknown addresses', () => {
    expect(isUnlimitedEmail(null)).toBe(false);
    expect(isUnlimitedEmail('')).toBe(false);
    expect(isUnlimitedEmail('someone@example.com')).toBe(false);
  });
});
