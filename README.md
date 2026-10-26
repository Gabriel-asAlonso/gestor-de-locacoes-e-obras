# Locações e Recebíveis — Módulo 1

Sistema para gestão de carteiras, imóveis, unidades, locatários, contratos, cobranças, recebimentos, despesas e obras. Os cadastros e operações são atendidos por uma API Hono com banco SQLite; a interface React consome essa API e aplica as permissões do usuário autenticado.

## Requisitos

- Node.js `>= 24.15.0`
- npm
- Espaço para dependências, banco local e arquivos enviados

## Instalação local

1. Extraia o pacote e abra a pasta no terminal.
2. Instale as dependências com `npm ci`.
3. Crie a configuração local a partir de `.env.example` e defina os segredos JWT.
4. Inicialize o banco com `npm run db:migrate` e crie o administrador com `npm run db:create-admin`.
5. Em um terminal, inicie a API com `npm run api:dev`.
6. Em outro, inicie a interface com `npm run dev` e abra o endereço informado (normalmente `http://localhost:5173`).

O front encaminha chamadas `/api` para `http://127.0.0.1:3001` no desenvolvimento. Em produção, publique a API Node/SQLite separadamente do front e configure `NEXT_PUBLIC_API_URL` ou um proxy reverso para `/api`.

## Operação e dados

- Migrations e uploads pertencem à instalação local e não devem ser versionados nem compartilhados junto do código.
- A pré-importação é aditiva: registros provisórios permanecem disponíveis para complementação no sistema e não são excluídos automaticamente.
- Arquivos de imóveis, unidades, locatários, contratos, cobranças, itens, recebimentos, negociações e despesas são persistidos pelo servidor. Arquivos ligados a uma obra podem ser incluídos no Diário da obra.
- O sistema não cria usuários de teste nem dados operacionais fictícios durante a instalação.

## Verificações

- `npm run api:test` — testes da API e persistência em bancos temporários
- `npm run test:client` — testes de serviços do cliente
- `npm run test:db` — migrations e integridade do banco
- `npm run typecheck:frontend` e `npm run api:typecheck` — validação TypeScript

Em Windows, os wrappers `npm run build` e `npm run lint` dependem de Bash/WSL. Para validar o build localmente sem Bash, use `node node_modules/vite/bin/vite.js build`.

## Entrega

O pacote de entrega é criado somente com a árvore Git limpa por `npm run release:package`. Ele é gerado a partir do commit atual e não inclui banco local, uploads, dados de pré-importação, dependências, arquivos de ambiente ou materiais internos de auditoria.
