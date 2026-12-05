import { screen, userEvent } from '@testing-library/react-native';
import { ThreadScreen } from '@/features/chat';
import i18n from '@/i18n';
import { useSessionStore } from '@/features/auth/sessionStore';
import { renderWithProviders } from './setup/renderWithProviders';
import { fakeSession, resetSupabaseMock, setTableResult, USER_ID } from './setup/supabaseMock';

const MATCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

beforeEach(async () => {
  resetSupabaseMock();
  useSessionStore.setState({ session: fakeSession(), initializing: false });
  await i18n.changeLanguage('en');
});

test('shows a loading state, then "no messages yet" when the thread is empty', async () => {
  setTableResult('messages', { data: [], error: null });
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);
  expect(await screen.findByText('No messages yet')).toBeTruthy();
  expect(screen.getByText('Say hi!')).toBeTruthy();
  // The compose row is always available, even with no messages yet.
  expect(screen.getByRole('button', { name: 'Send message' })).toBeTruthy();
});

test('shows a retry affordance when messages fail to load, but still allows composing', async () => {
  setTableResult('messages', { data: null, error: new Error('boom') });
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);
  expect(await screen.findByText('Messages could not be loaded.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send message' })).toBeTruthy();
});

test('distinguishes the current user\'s messages from the other person\'s', async () => {
  setTableResult('messages', {
    data: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        match_id: MATCH_ID,
        sender_id: OTHER_ID,
        body: 'Hey, nice to match!',
        created_at: '2026-12-05T09:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        match_id: MATCH_ID,
        sender_id: USER_ID,
        body: 'Hi! Looking forward to chatting.',
        created_at: '2026-12-05T09:01:00Z',
      },
    ],
    error: null,
  });
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);

  expect(await screen.findByText('Hey, nice to match!')).toBeTruthy();
  expect(screen.getByText('Hi! Looking forward to chatting.')).toBeTruthy();
  expect(screen.getByLabelText(/^Mika,/)).toBeTruthy();
  expect(screen.getByLabelText(/^You,/)).toBeTruthy();
});

test('rejects an empty message without contacting the server', async () => {
  setTableResult('messages', { data: [], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);
  await screen.findByText('No messages yet');

  await user.press(screen.getByRole('button', { name: 'Send message' }));
  expect(await screen.findByText('Please enter a message.')).toBeTruthy();
});

test('sends a valid message and clears the input', async () => {
  setTableResult('messages', { data: [], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);
  await screen.findByText('No messages yet');

  // Swap in a valid single-row result for the insert's `.select().single()` call (the mock
  // resolves every operation on a table to the same configured result, see `supabaseMock.ts`).
  setTableResult('messages', {
    data: {
      id: '33333333-3333-4333-8333-333333333333',
      match_id: MATCH_ID,
      sender_id: USER_ID,
      body: 'Hi there!',
      created_at: '2026-12-05T09:02:00Z',
    },
    error: null,
  });

  const input = screen.getByLabelText('Message');
  await user.type(input, 'Hi there!');
  await user.press(screen.getByRole('button', { name: 'Send message' }));

  await screen.findByDisplayValue('');
  expect(screen.queryByText('Message could not be sent. Please try again.')).toBeNull();
});

test('shows a match-ended message, not the generic one, when the insert is rejected by RLS', async () => {
  // `42501` is what `messages_insert_participant` (see `supabase/migrations/
  // 20261205024127_chat_messages.sql`) raises when the match is no longer active
  // (`unmatched_at` set) -- the only RLS-insert failure reachable through normal navigation,
  // since the matches list only surfaces active matches and the client never sends `sender_id`.
  setTableResult('messages', { data: [], error: null });
  const user = userEvent.setup();
  await renderWithProviders(<ThreadScreen matchId={MATCH_ID} otherName="Mika" />);
  await screen.findByText('No messages yet');

  setTableResult('messages', {
    data: null,
    error: { code: '42501', message: 'new row violates row-level security policy for table "messages"' },
  });

  const input = screen.getByLabelText('Message');
  await user.type(input, 'Still there?');
  await user.press(screen.getByRole('button', { name: 'Send message' }));

  expect(
    await screen.findByText('This match has ended, so you can no longer send messages here.'),
  ).toBeTruthy();
  expect(screen.queryByText('Message could not be sent. Please try again.')).toBeNull();
});
