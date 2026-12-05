import de from '../src/i18n/de.json';
import en from '../src/i18n/en.json';
import { WG_TYPES } from '../src/features/profile';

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

// Lifestyle tag labels come straight from the `lifestyle_tags` DB catalog (`label_de`/
// `label_en`), not an app-side i18n dictionary (see `DiscoverCardView.tsx` and
// `@/features/profile`'s `TagPicker`), so there is nothing to check for tags here.
test('every WG type used by cards has a label in both languages', () => {
  for (const lang of [de, en]) {
    for (const w of WG_TYPES) expect(lang.wgType[w]).toBeTruthy();
  }
});
