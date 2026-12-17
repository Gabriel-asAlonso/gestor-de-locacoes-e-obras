# Deploy em VPS (Ubuntu 22.04/24.04)

Roteiro para publicar o sistema numa VPS própria (ex.: HostGator VPS NVMe 2: 1 vCPU, 2 GB RAM).
Comandos executados no servidor como `root` (ou com `sudo`). Troque `SEU_DOMINIO` pelo
endereço real (ex.: `locacoes.suaempresa.com.br`).

## Arquitetura

```
Internet ──443──> Nginx ──┬── /assets, imagens ───> /opt/locacoes/app/dist/client (disco)
                          ├── /api/* ─────────────> 127.0.0.1:3001  locacoes-api (Hono + SQLite)
                          └── demais rotas ───────> 127.0.0.1:3000  locacoes-web (vinext start)
```

| Caminho | Conteúdo | Dono |
| --- | --- | --- |
| `/opt/locacoes/releases/<versão>` | código de cada versão instalada | `locacoes` (pasta 755: o Nginx lê o build) |
| `/opt/locacoes/app` | link para a versão ativa | `root` |
| `/etc/locacoes/locacoes.env` | configuração e segredos (modelo: `deploy/locacoes.env.example`) | `root:locacoes`, 640 |
| `/var/lib/locacoes/` | `locacoes.sqlite` e `uploads/` (todo o dado do cliente) | `locacoes`, 750 |
| `/var/backups/locacoes/` | backups diários `.tar.gz` | `locacoes`, 700 |

As portas 3000 e 3001 ficam só em `127.0.0.1`. Se outro sistema for hospedado na mesma VPS,
ele precisa usar outras portas e o próprio bloco `server` do Nginx.

## 1. Preparar o servidor (uma vez)

```bash
apt update && apt upgrade -y
apt install -y nginx certbot python3-certbot-nginx unzip curl ufw fail2ban unattended-upgrades

# Node.js 24 (o sistema exige >= 24.15)
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
node --version

# Swap de 2 GB: evita falta de memória no build e em picos
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Firewall: só SSH e web. Confira a porta do SSH antes (na HostGator é 22022):
#   sshd -T | grep '^port'
# Liberar a porta errada tranca o acesso ao servidor.
ufw allow 22022/tcp && ufw allow 'Nginx Full' && ufw --force enable
# A imagem da HostGator vem com o serviço desativado no boot: sem isto o firewall
# some no primeiro reinício.
systemctl enable ufw

# Bloqueio de força bruta no SSH (mesma porta)
printf '[sshd]\nenabled = true\nport = 22022\nmaxretry = 5\nbantime = 1h\n' > /etc/fail2ban/jail.d/sshd.local
systemctl restart fail2ban

# Atualizações de segurança automáticas, com reinício às 04:30 quando o kernel exigir
dpkg-reconfigure -plow unattended-upgrades
printf 'Unattended-Upgrade::Automatic-Reboot "true";\nUnattended-Upgrade::Automatic-Reboot-Time "04:30";\n' > /etc/apt/apt.conf.d/52reinicio-automatico

# Logs do sistema limitados a 500 MB
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=500M\nMaxRetentionSec=90day\n' > /etc/systemd/journald.conf.d/limite.conf
systemctl restart systemd-journald
```

Recomendado: entrar por chave SSH e desativar login por senha (`PasswordAuthentication no` em
`/etc/ssh/sshd_config`) **depois** de confirmar que a chave funciona.

## 2. Usuário, pastas e configuração

```bash
useradd --system --create-home --home-dir /opt/locacoes --shell /usr/sbin/nologin locacoes
mkdir -p /opt/locacoes/releases /var/lib/locacoes/uploads /var/backups/locacoes /etc/locacoes
chown -R locacoes:locacoes /opt/locacoes /var/lib/locacoes /var/backups/locacoes
# O Nginx (www-data) precisa ler o build em /opt/locacoes; o banco continua fechado.
chmod 755 /opt/locacoes && chmod 750 /var/lib/locacoes /var/lib/locacoes/uploads && chmod 700 /var/backups/locacoes
```

Copie `deploy/locacoes.env.example` para `/etc/locacoes/locacoes.env`, troque `SEU_DOMINIO` e
gere os dois segredos (um diferente do outro):

```bash
openssl rand -base64 48   # JWT_SECRET
openssl rand -base64 48   # JWT_REFRESH_SECRET
chown root:locacoes /etc/locacoes/locacoes.env && chmod 640 /etc/locacoes/locacoes.env
```

O assistente de ajuda usa `gpt-6-luna` quando `OPENAI_API_KEY` está preenchida. Para ativá-lo, adicione a chave ao arquivo privado `/etc/locacoes/locacoes.env` e reinicie `locacoes-api`; nunca a coloque no frontend nem no pacote versionado. Sem a chave, as orientações revisadas continuam disponíveis.

A integração envia à OpenAI a pergunta, a tela, o contexto recente e os resultados necessários para responder, com limites de tamanho e store: false. As planilhas são processadas localmente. A API valida a sessão, as permissões e a confirmação do usuário antes de cada gravação e registra a alteração na auditoria.

## 3. Banco de dados

**Levar o banco atual (dados já migrados do cliente).** No computador de origem, pare a API
local e envie o arquivo oficial `.data/locacoes.sqlite` (e `.data/uploads/`, se existir):

```bash
scp .data/locacoes.sqlite root@IP_DA_VPS:/var/lib/locacoes/locacoes.sqlite
```

No servidor:

```bash
chown locacoes:locacoes /var/lib/locacoes/locacoes.sqlite && chmod 640 /var/lib/locacoes/locacoes.sqlite
```

Não envie os arquivos `-wal`/`-shm` de uma API ainda em execução: pare-a antes da cópia.
O passo 5 aplica as migrations pendentes (se houver) e só depois sobe a API.

**Ou começar com banco vazio:** pule a cópia; depois do passo 5, crie a conta Master única:

```bash
cd /opt/locacoes/app
sudo -u locacoes ADMIN_EMAIL=... ADMIN_PASSWORD='...' ADMIN_NAME='...' \
  node --env-file=/etc/locacoes/locacoes.env scripts/create-admin.mjs
```

## 4. Serviços

Com o ZIP da versão no servidor (gerado por `npm run release:package`, ver `RELEASE-CHECKLIST.md`),
extraia só a pasta `deploy/` para instalar os arquivos de sistema:

```bash
unzip -q /root/locacoes-recebiveis-modulo-1-*.zip 'locacoes-recebiveis-modulo-1/deploy/*' -d /root/pacote
D=/root/pacote/locacoes-recebiveis-modulo-1/deploy
cp $D/systemd/*.service $D/systemd/*.timer /etc/systemd/system/
cp $D/nginx/locacoes-proxy.conf /etc/nginx/snippets/
systemctl daemon-reload
systemctl enable locacoes-api locacoes-web
```

## 5. Instalar a versão

```bash
bash $D/atualizar.sh /root/locacoes-recebiveis-modulo-1-0.1.0-<commit>.zip
```

O script faz backup (se já houver banco), `npm ci`, build, aplica migrations, ativa a versão e
confere `/health` e a interface. Se o `npm ci` recusar scripts de instalação (aviso
`install-scripts` do npm 11), aprove os pacotes listados com `npm install-scripts approve <pacote>`
e rode o script de novo com um novo ZIP ou após apagar a pasta da versão em `releases/`.

## 6. Domínio, HTTPS e Nginx

No painel do domínio (Registro.br: **DNS → Configurar endereçamento**), aponte o domínio e o
`www` para o IP da VPS (registros tipo A) e espere propagar:

```bash
getent hosts SEU_DOMINIO www.SEU_DOMINIO     # os dois devem mostrar o IP da VPS
```

Emita o certificado enquanto o site padrão do Nginx ainda está ativo (o modelo do sistema já
aponta para os arquivos do certificado, então ele precisa existir antes):

```bash
certbot certonly --nginx -d SEU_DOMINIO -d www.SEU_DOMINIO --agree-tos --register-unsafely-without-email
```

Depois instale o site, que redireciona HTTP, `www` e o IP para `https://SEU_DOMINIO`:

```bash
sed 's/SEU_DOMINIO/exemplo.com.br/g' $D/nginx/locacoes.conf > /etc/nginx/sites-available/locacoes
ln -sfn /etc/nginx/sites-available/locacoes /etc/nginx/sites-enabled/locacoes
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
sed -i 's#^CORS_ORIGINS=.*#CORS_ORIGINS=https://exemplo.com.br#' /etc/locacoes/locacoes.env
systemctl restart locacoes-api
certbot renew --dry-run          # confirma que a renovação automática funciona
```

O certificado vale 90 dias e o `certbot.timer` renova sozinho (`systemctl list-timers | grep certbot`).

## 7. Backup diário

```bash
systemctl enable --now locacoes-backup.timer
systemctl start locacoes-backup.service && journalctl -u locacoes-backup -n 5
ls -lh /var/backups/locacoes
```

Gera `/var/backups/locacoes/locacoes-AAAAMMDD-HHMMSS.tar.gz` às 03:15 (banco com verificação de
integridade + uploads), mantendo 30 dias. **O backup na própria VPS não protege contra perda do
servidor:** copie os arquivos regularmente para fora dele (outro provedor, Google Drive via
`rclone`, ou baixe-os com `scp`).

Restaurar um backup:

```bash
systemctl stop locacoes-api locacoes-web
tar -xzf /var/backups/locacoes/locacoes-AAAAMMDD-HHMMSS.tar.gz -C /tmp
install -o locacoes -g locacoes -m 640 /tmp/locacoes-AAAAMMDD-HHMMSS/locacoes.sqlite /var/lib/locacoes/locacoes.sqlite
rm -f /var/lib/locacoes/locacoes.sqlite-wal /var/lib/locacoes/locacoes.sqlite-shm
# uploads: substituir /var/lib/locacoes/uploads pela pasta uploads/ do mesmo backup, se existir
systemctl start locacoes-api locacoes-web
```

## 8. Resumo financeiro diário por e-mail

O envio é interno: o resumo considera usuários ativos com permissão para os assuntos selecionados. Inclui cobranças, recebimentos e estornos, contas a pagar e contratos próximos do término. Configure as credenciais OAuth do Gmail e `GMAIL_SENDER_EMAIL` em `/etc/locacoes/locacoes.env`; use uma conta Google dedicada e mantenha o arquivo protegido (`root:locacoes`, modo `640`). Usuários recebem no e-mail da conta; o Master pode configurar outro endereço na tela de notificações. Endereços cadastrados para locatários são bloqueados pelo serviço. `EMAIL_DAILY_SUMMARY_USER_ALLOWLIST` é uma lista opcional, separada por vírgulas, de contas de usuário autorizadas a receber o resumo; vazia, mantém todos os usuários internos elegíveis.

Depois de configurar a conta Gmail e as credenciais OAuth, instale os arquivos `locacoes-email-resumo.service` e `locacoes-email-resumo.timer` junto com os outros arquivos de `deploy/systemd/`, rode `systemctl daemon-reload` e habilite o timer:

```bash
systemctl enable --now locacoes-email-resumo.timer
systemctl start locacoes-email-resumo.service
journalctl -u locacoes-email-resumo -n 30
```

O timer verifica os envios a cada minuto. Cada usuário configura horário, fuso e assuntos em Configurações → Notificações por e-mail; o padrão é 08:00 em `America/Sao_Paulo`. O resumo agrega cobranças vencendo nos próximos sete dias e vencidas, novas cobranças e recebimentos/estornos de ontem. Também pode incluir contas a pagar com vencimento em até sete dias ou em atraso e contratos ativos com término nos próximos 30 dias ou até 30 dias ultrapassado. Se não houver conteúdo relevante, nenhum e-mail é enviado. A chave diária no banco evita duplicidade; uma falha pode gerar até duas novas tentativas, espaçadas em dez minutos. Se todos os assuntos estiverem desativados, o resumo fica pausado. Depois de atualizar o timer, execute `systemctl daemon-reload` e `systemctl restart locacoes-email-resumo.timer`. A migration `0022_email_preferences` deve estar aplicada antes de iniciar a API e o agendador.

## 9. Aceite

Antes de liberar aos usuários, execute o roteiro "Aceite após a publicação" de
`INSTRUCOES-DE-INSTALACAO.md` no endereço publicado e confirme também:

- `https://SEU_DOMINIO/.vite/manifest.json` responde 403/404;
- `curl -I https://SEU_DOMINIO` mostra `Strict-Transport-Security` e `X-Frame-Options`;
- `ss -tlnp | grep -E ':300[01]'` mostra as portas só em `127.0.0.1`.

## Operação

```bash
systemctl status locacoes-api locacoes-web
journalctl -u locacoes-api -f          # logs da API (JSON)
systemctl restart locacoes-api locacoes-web
```

## Atualização

Gere o novo ZIP, envie ao servidor e rode `bash /opt/locacoes/app/deploy/atualizar.sh <zip>`.

## Reversão

```bash
systemctl stop locacoes-web locacoes-api
ls /opt/locacoes/releases                       # escolha a versão anterior
ln -sfn /opt/locacoes/releases/<anterior> /opt/locacoes/app
# Se a versão nova aplicou migrations, restaure também o backup feito pelo atualizar.sh (seção 7).
systemctl start locacoes-api locacoes-web
```

Nunca use `db:rollback` numa base com dados: ele só atua em banco vazio.
