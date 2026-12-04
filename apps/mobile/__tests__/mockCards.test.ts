import { mockCards } from '@/features/discover/mockCards';

// Mock data is committed to a public repo and mirrors what other users would see.
test('mock cards contain no birthdate, email, address or coordinate fields', () => {
  const forbidden = /birth|email|address|street|plz|postal|lat|lng|lon|coord|location/i;
  for (const card of mockCards) {
    for (const key of Object.keys(card)) expect(key).not.toMatch(forbidden);
    expect(JSON.stringify(card)).not.toMatch(/@/);
  }
});
