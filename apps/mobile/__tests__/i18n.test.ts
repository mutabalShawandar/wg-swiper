import de from '../src/i18n/de.json';
import en from '../src/i18n/en.json';
import type { LifestyleTag, WgType } from '../src/features/discover/types';

const keys = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );

test('de and en have identical keys', () => {
  expect(keys(de).sort()).toEqual(keys(en).sort());
});

test('discover namespace exists in both languages with non-empty values', () => {
  for (const lang of [de, en]) {
    const discover = keys(lang).filter((k) => k.startsWith('discover.'));
    expect(discover.length).toBeGreaterThan(20);
    const flat = (o: Record<string, unknown>, path: string) =>
      path.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], o);
    for (const k of discover) expect(String(flat(lang, k)).trim()).not.toBe('');
  }
});

test('every tag and WG type used by cards has a label in both languages', () => {
  const tags: LifestyleTag[] = [
    'nonSmoker',
    'smoker',
    'pets',
    'tidy',
    'nightOwl',
    'earlyBird',
    'cookingTogether',
    'quiet',
    'social',
  ];
  const wgTypes: WgType[] = ['student', 'professional', 'mixed', 'purpose'];
  for (const lang of [de, en]) {
    for (const tag of tags) expect(lang.discover.tags[tag]).toBeTruthy();
    for (const w of wgTypes) expect(lang.discover.wgType[w]).toBeTruthy();
  }
});
