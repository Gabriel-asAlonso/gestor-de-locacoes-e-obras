import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const envFile = resolve(process.cwd(), '.env');
const clientId = process.env.GMAIL_OAUTH_CLIENT_ID;
const clientSecret = process.env.GMAIL_OAUTH_CLIENT_SECRET;
const senderEmail = process.env.GMAIL_SENDER_EMAIL;
const existingRefreshToken = process.env.GMAIL_OAUTH_REFRESH_TOKEN;

if (!clientId || !clientSecret || !senderEmail) {
  throw new Error('Configure GMAIL_OAUTH_CLIENT_ID, GMAIL_OAUTH_CLIENT_SECRET e GMAIL_SENDER_EMAIL no .env.');
}

if (existingRefreshToken) {
  throw new Error('GMAIL_OAUTH_REFRESH_TOKEN já está preenchido. Remova-o do .env antes de gerar outro.');
}

const verifier = randomBytes(32).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const state = randomBytes(24).toString('base64url');
const server = createServer();

server.on('request', async (request, response) => {
  const callback = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (callback.pathname !== '/oauth2/callback') {
    response.writeHead(404).end('Not found');
    return;
  }

  if (callback.searchParams.get('state') !== state) {
    response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('Estado OAuth inválido. Feche esta janela.');
    return;
  }

  const authorizationError = callback.searchParams.get('error');
  const code = callback.searchParams.get('code');
  if (authorizationError || !code) {
    response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('Autorização não concluída. Você pode fechar esta janela.');
    console.error(`Autorização não concluída (${authorizationError ?? 'código ausente'}).`);
    server.close();
    process.exitCode = 1;
    return;
  }

  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        code_verifier: verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    });
    const tokenResult = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenResult.refresh_token) {
      const reason = typeof tokenResult.error === 'string' ? tokenResult.error : `HTTP ${tokenResponse.status}`;
      throw new Error(`O Google não retornou um refresh token (${reason}).`);
    }

    let envContents = await readFile(envFile, 'utf8');
    const refreshLine = `GMAIL_OAUTH_REFRESH_TOKEN=${tokenResult.refresh_token}`;
    const refreshPattern = /^\s*GMAIL_OAUTH_REFRESH_TOKEN\s*=.*$/m;
    if (refreshPattern.test(envContents)) {
      envContents = envContents.replace(refreshPattern, refreshLine);
    } else {
      const separator = envContents.length > 0 && !envContents.endsWith('\n') ? '\r\n' : '';
      envContents += `${separator}${refreshLine}\r\n`;
    }
    await writeFile(envFile, envContents, 'utf8');

    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end('<p>Autorização concluída. O refresh token foi salvo no .env. Você pode fechar esta janela.</p>');
    console.log('Autorização concluída. Refresh token salvo no .env; nenhum token foi exibido.');
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end('Não foi possível concluir a autorização. Veja a mensagem no terminal.');
    console.error(error instanceof Error ? error.message : 'Falha desconhecida ao salvar o refresh token.');
    process.exitCode = 1;
  } finally {
    server.close();
  }
});

const address = await new Promise((resolveListen, rejectListen) => {
  server.once('error', rejectListen);
  server.listen(0, '127.0.0.1', () => resolveListen(server.address()));
});

const redirectUri = `http://127.0.0.1:${address.port}/oauth2/callback`;
const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authorizationUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/gmail.send',
  access_type: 'offline',
  prompt: 'consent',
  login_hint: senderEmail,
  state,
  code_challenge: challenge,
  code_challenge_method: 'S256',
}).toString();

console.log('Abra este endereço no navegador, autorize com a conta remetente e aguarde o retorno para esta janela:');
console.log(authorizationUrl.toString());
console.log('Aguardando autorização local...');
