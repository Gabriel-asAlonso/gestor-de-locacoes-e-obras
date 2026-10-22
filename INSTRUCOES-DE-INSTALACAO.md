# Instalação — Locações e Recebíveis

Estas instruções configuram uma instalação operacional local. O pacote não leva banco, uploads, usuários, credenciais ou dados de pré-importação.

## Requisitos

- Node.js `24.15.0` ou superior
- npm
- Acesso local de leitura e escrita à pasta da aplicação

Confira as versões:

```bash
node --version
npm --version
```

## Configuração

1. Extraia o ZIP e abra a pasta extraída em um terminal.
2. Instale as dependências:

```bash
npm ci
```

3. Crie o arquivo de ambiente a partir de `.env.example` e informe, no mínimo, `JWT_SECRET` e `JWT_REFRESH_SECRET` com 32 ou mais caracteres. Defina também as credenciais do administrador inicial usadas por `npm run db:create-admin`.
4. Prepare o banco e o primeiro acesso:

```bash
npm run db:migrate
npm run db:create-admin
```

Esses comandos atuam apenas no banco definido pelo ambiente local. Antes de atualizar uma instalação que já tenha dados, faça e valide um backup do banco e dos uploads.

## Execução em desenvolvimento

Em um terminal, inicie a API:

```bash
npm run api:dev
```

Em outro terminal, inicie a interface:

```bash
npm run dev
```

Abra o endereço exibido, normalmente `http://localhost:5173`. Durante o desenvolvimento, a interface encaminha `/api` para `http://127.0.0.1:3001`.

## Produção e homologação

A API Node/SQLite e a interface devem estar acessíveis uma à outra. Use `NEXT_PUBLIC_API_URL` no build ou configure um proxy reverso que encaminhe `/api` à API. Não publique o banco SQLite, `.env`, a pasta de uploads ou dados de pré-importação junto dos arquivos estáticos.

Em Linux ou WSL, gere o build com:

```bash
npm run build
```

No Windows sem Bash/WSL, execute:

```powershell
node node_modules/vite/bin/vite.js build
```

## Atualizações

1. Faça backup validado do banco e dos uploads.
2. Substitua o código pela versão aprovada.
3. Execute `npm ci` e `npm run db:migrate`.
4. Inicie os serviços e valide login, dados e anexos antes de liberar o acesso dos usuários.

Não execute importações de lote sobre uma base em operação sem a conferência responsável: a pré-importação é aditiva e preserva os cadastros existentes.

## Aceite após a publicação

Antes de liberar o sistema aos usuários, um responsável técnico deve registrar o resultado destas verificações no ambiente publicado:

1. A interface usa a URL de API de produção (ou o proxy `/api`) e a API responde sem erro de CORS.
2. Um administrador consegue entrar e consultar os cadastros pré-importados, sem executar nova importação.
3. Um cadastro de teste controlado pode ser criado, atualizado e recarregado sem perda de dados; ele deve ser removido pelo fluxo normal se não for necessário.
4. Um anexo permitido pode ser enviado, listado após recarregar, baixado e retirado pelo fluxo normal.
5. Um perfil somente-leitura consulta o recurso, mas recebe bloqueio ao tentar criar, alterar, anexar ou retirar dados.
6. Banco SQLite e diretório de uploads permanecem fora do diretório público da interface e fora de qualquer rotina de sincronização de código.
7. O backup executado antes da atualização está identificado e sua restauração foi validada em local seguro.

## Reversão segura

Se houver falha de publicação, interrompa a liberação de novos usuários e preserve os logs do incidente. Restaure juntos o banco SQLite e o diretório de uploads a partir do mesmo ponto de backup, retorne o código ao pacote anterior aprovado e então valide login, cadastros e anexos.

Não use `npm run db:rollback` em uma base com dados operacionais: o comando é restrito a bases vazias. Também não execute `db:seed` nem `db:import` como procedimento de reversão.
