# Locações e Recebíveis

Sistema de gestão de carteiras, imóveis, unidades, locatários, contratos, cobranças, recebimentos, despesas e obras. A interface React consome uma API Hono; os dados operacionais e anexos ficam na instalação local da API, com banco SQLite.

## Requisitos

- Node.js 24.15.0 ou superior e npm.
- Bash/WSL no Windows para os comandos `npm run build` e `npm run lint` (os scripts usam Bash; o build também usa `timeout` do GNU).
- Espaço local para dependências, banco e arquivos enviados.

## Preparar o ambiente de desenvolvimento

```bash
git clone https://github.com/Gabriel-asAlonso/gestor-de-locacoes-e-obras.git
cd gestor-de-locacoes-e-obras
npm ci
cp .env.example .env
```

No PowerShell, use `Copy-Item .env.example .env` no lugar de `cp`. Preencha no seu `.env` pelo menos `JWT_SECRET`, `JWT_REFRESH_SECRET`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`. Os dois segredos JWT devem ser diferentes e ter no mínimo 32 caracteres. `.env`, banco e uploads são locais e não devem ser enviados ao GitHub. Nunca use dados reais de clientes para testes.

Prepare somente o seu banco local:

```bash
npm run db:migrate
npm run db:create-admin
```

Inicie a API e a interface em terminais separados:

```bash
npm run api:dev
npm run dev
```

Abra o endereço informado pelo Vite, normalmente `http://localhost:5173`. Em desenvolvimento, `/api` é encaminhado para `http://127.0.0.1:3001`. Se alguma porta mudar, ajuste `APP_PORT` e `API_PROXY_TARGET` no `.env`.

## Branches e colaboração

| Branch | Uso |
| --- | --- |
| `produção` | Retrato da versão liberada. Recebe atualizações da `main` somente após validação. |
| `main` | Integração do trabalho aprovado. |
| `arthur` | Branch de trabalho do colaborador Arthur. |

Arthur pode sincronizar sua branch com a `main` e abrir um Pull Request de `arthur` para `main` quando a mudança estiver pronta. Descreva no PR o objetivo, as áreas alteradas, as verificações executadas e qualquer migration ou configuração necessária. O responsável pelo projeto revisa antes da integração. Evite enviar commits diretamente para `produção`; a promoção de versão deve ser feita por PR de `main` para `produção` após os testes e a conferência da instalação.

Para trabalhar em uma mudança isolada sem misturar entregas, crie uma branch curta a partir de `main`, como `feature/nome-da-funcionalidade` ou `fix/nome-do-problema`. Não inclua `.env`, dados de clientes, bancos, uploads, logs, caches ou artefatos de protótipo nos commits.

## Verificações antes do Pull Request

```bash
npm run typecheck:frontend
npm run api:typecheck
npm run api:test
npm run test:client
npm run test:db
```

Em Linux ou WSL, execute também `npm run lint` e `npm run build`. No Windows sem Bash/WSL, o build pode ser conferido com `node node_modules/vite/bin/vite.js build`; isso não substitui o script completo de validação do pacote.

## Implantação e dados

A API Node/SQLite e a interface são publicadas separadamente. Configure `NEXT_PUBLIC_API_URL` no build ou um proxy reverso para `/api`. Consulte [instruções de instalação](INSTRUCOES-DE-INSTALACAO.md) e [guia de deploy](deploy/README.md) para instalação, backup, atualização e reversão.

Migrations de estrutura ficam em `drizzle/` e são versionadas. O banco de cada instalação, uploads, credenciais e lotes de pré-importação não são versionados. A pré-importação é aditiva: registros provisórios permanecem disponíveis para complementação e não são excluídos automaticamente. A instalação não cria usuários de teste nem dados operacionais fictícios.

O pacote de entrega é gerado a partir de uma árvore Git limpa com `npm run release:package`. Ele usa o commit atual e exclui banco, uploads, dependências, arquivos de ambiente e materiais internos.
