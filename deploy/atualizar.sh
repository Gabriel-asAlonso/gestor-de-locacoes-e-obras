#!/usr/bin/env bash
# Instala uma versão do sistema no servidor a partir do ZIP gerado por
# `npm run release:package`: backup → dependências → build → migrations → troca → verificação.
# Cada versão fica em /opt/locacoes/releases/<nome>; /opt/locacoes/app aponta para a ativa,
# então voltar à versão anterior é trocar o link (ver deploy/README.md, "Reversão").
#
# Uso: sudo bash deploy/atualizar.sh /root/locacoes-recebiveis-modulo-1-0.1.0-abc123def456.zip
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Execute com sudo." >&2; exit 1; }
[[ $# -eq 1 && -f $1 ]] || { echo "Informe o caminho do ZIP da versão." >&2; exit 1; }

ZIP=$(realpath "$1")
BASE=/opt/locacoes
ENV_FILE=/etc/locacoes/locacoes.env
NAME=$(basename "$ZIP" .zip)
TARGET=$BASE/releases/$NAME
PREVIOUS=$([[ -L $BASE/app ]] && readlink -f "$BASE/app" || true)
as_app() { sudo -u locacoes -H "$@"; }

[[ -f $ENV_FILE ]] || { echo "Falta $ENV_FILE (modelo em deploy/locacoes.env.example)." >&2; exit 1; }
[[ ! -e $TARGET ]] || { echo "Esta versão já existe em $TARGET." >&2; exit 1; }

echo "==> 1/7 Extraindo $NAME"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
unzip -q "$ZIP" -d "$TMP"
mkdir -p "$BASE/releases"
mv "$TMP/locacoes-recebiveis-modulo-1" "$TARGET"
chown -R locacoes:locacoes "$TARGET"

echo "==> 2/7 Backup do banco e dos uploads"
if [[ -f /var/lib/locacoes/locacoes.sqlite ]]; then
  as_app bash -c "umask 077 && cd '$TARGET' && node --env-file='$ENV_FILE' scripts/backup.mjs"
else
  echo "    (primeira instalação: ainda não há banco)"
fi

echo "==> 3/7 Instalando dependências"
as_app bash -c "cd '$TARGET' && npm ci --no-audit --no-fund"

echo "==> 4/7 Gerando o build de produção"
as_app bash -c "cd '$TARGET' && npx vinext build"

echo "==> 5/7 Parando os serviços e aplicando migrations"
systemctl stop locacoes-web locacoes-api 2>/dev/null || true
as_app bash -c "cd '$TARGET' && node --env-file='$ENV_FILE' scripts/db.mjs migrate"

echo "==> 6/7 Ativando a versão"
ln -sfn "$TARGET" "$BASE/app"
systemctl start locacoes-api locacoes-web

echo "==> 7/7 Verificando"
for _ in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3001/health >/dev/null 2>&1 && curl -fsS -o /dev/null http://127.0.0.1:3000/ 2>/dev/null; then
    echo "OK: versão $NAME ativa."
    [[ -n $PREVIOUS ]] && echo "Versão anterior preservada em $PREVIOUS"
    exit 0
  fi
  sleep 1
done

echo "FALHA: os serviços não responderam. Veja: journalctl -u locacoes-api -u locacoes-web -n 100" >&2
[[ -n $PREVIOUS ]] && echo "Para voltar: ln -sfn '$PREVIOUS' $BASE/app e restaure o backup do passo 2 (deploy/README.md, Reversão)." >&2
exit 1
