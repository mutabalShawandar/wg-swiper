import { Redirect } from 'expo-router';

/**
 * Target of the `wgswiper://auth/callback` deep link. OAuth codes are exchanged by the browser
 * session that started the flow (src/features/auth/social.ts); if the router also receives the
 * link, it just returns to the entry route. Codes in the URL are never read or logged here.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
