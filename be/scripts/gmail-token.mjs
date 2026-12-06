// Gets the Gmail refresh token the API sends its emails with. Run it once, on your
// own computer, and sign in with the Gmail account that should send PicCap's mail:
//
//   GMAIL_CLIENT_ID=... GMAIL_CLIENT_SECRET=... npm run gmail:token
//
// (or put the two in .env). The OAuth client must be a "Desktop app" client in
// Google Cloud, and the Gmail API must be enabled in that project. It prints the
// GMAIL_REFRESH_TOKEN to put in the server's environment. Nothing is saved.
import { createServer } from 'node:http';

try {
  process.loadEnvFile('.env');
} catch {}
const clientId = process.env.GMAIL_CLIENT_ID?.trim();
const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
if (!clientId || !clientSecret) {
  console.error('Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET first (see the top of this file).');
  process.exit(1);
}

const server = createServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const redirectUri = `http://127.0.0.1:${server.address().port}`;

const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
url.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/gmail.send',
  // A refresh token, even if this account allowed the client before.
  access_type: 'offline',
  prompt: 'consent',
}).toString();

console.log('\nOpen this address, sign in with the sending Gmail account and allow it:\n');
console.log(url.toString(), '\n');

server.on('request', async (req, res) => {
  const params = new URL(req.url, redirectUri).searchParams;
  const code = params.get('code');
  if (!code) {
    res.end(`No code: ${params.get('error') ?? 'unknown error'}`);
    return;
  }
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const body = await tokenRes.json();
  if (!body.refresh_token) {
    res.end('Google gave no refresh token. See the terminal.');
    console.error('No refresh token:', body);
  } else {
    res.end('Done: go back to the terminal.');
    console.log('Put this in the server environment (keep it secret):\n');
    console.log(`GMAIL_REFRESH_TOKEN=${body.refresh_token}\n`);
  }
  server.close();
});
