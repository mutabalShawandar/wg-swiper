import { basicsSchema, isAtLeast18, seekerPrefsSchema } from '@/features/profile/schemas';

describe('isAtLeast18', () => {
  const today = new Date('2026-12-05T00:00:00Z');

  test('exactly 18 today is allowed', () => {
    expect(isAtLeast18('2008-12-05', today)).toBe(true);
  });

  test('18th birthday is tomorrow, so still 17', () => {
    expect(isAtLeast18('2008-12-06', today)).toBe(false);
  });

  test('clearly an adult', () => {
    expect(isAtLeast18('1990-01-01', today)).toBe(true);
  });
});

describe('basicsSchema', () => {
  test('rejects an under-18 birthdate', () => {
    const parsed = basicsSchema.safeParse({
      displayName: 'Mika',
      birthdate: '2015-01-01',
      role: 'seeker',
    });
    expect(parsed.success).toBe(false);
  });

  test('rejects a malformed date', () => {
    const parsed = basicsSchema.safeParse({
      displayName: 'Mika',
      birthdate: '20-01-01',
      role: 'seeker',
    });
    expect(parsed.success).toBe(false);
  });

  test('accepts a valid adult profile', () => {
    const parsed = basicsSchema.safeParse({
      displayName: 'Mika',
      birthdate: '1995-05-20',
      role: 'host',
    });
    expect(parsed.success).toBe(true);
  });

  test('rejects an empty display name', () => {
    const parsed = basicsSchema.safeParse({
      displayName: '  ',
      birthdate: '1995-05-20',
      role: 'seeker',
    });
    expect(parsed.success).toBe(false);
  });
});

describe('seekerPrefsSchema', () => {
  test('requires a non-empty city', () => {
    const parsed = seekerPrefsSchema.safeParse({
      city: '',
      budgetMax: 600,
      preferredWgTypes: [],
      moveInFrom: '',
    });
    expect(parsed.success).toBe(false);
  });

  test('coerces a numeric string budget', () => {
    const parsed = seekerPrefsSchema.safeParse({
      city: 'Berlin',
      budgetMax: '650',
      preferredWgTypes: ['studenten_wg'],
      moveInFrom: '',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.budgetMax).toBe(650);
  });

  test('rejects a budget outside the DB range', () => {
    const parsed = seekerPrefsSchema.safeParse({
      city: 'Berlin',
      budgetMax: 50000,
      preferredWgTypes: [],
      moveInFrom: '',
    });
    expect(parsed.success).toBe(false);
  });

  test('an empty move-in date is allowed (column is nullable)', () => {
    const parsed = seekerPrefsSchema.safeParse({
      city: 'Berlin',
      budgetMax: 600,
      preferredWgTypes: [],
      moveInFrom: '',
    });
    expect(parsed.success).toBe(true);
  });

  test('rejects a malformed move-in date', () => {
    const parsed = seekerPrefsSchema.safeParse({
      city: 'Berlin',
      budgetMax: 600,
      preferredWgTypes: [],
      moveInFrom: '01-01-2026',
    });
    expect(parsed.success).toBe(false);
  });
});
