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

## Assistente operacional

O assistente usa o GPT-6 Luna para interpretar pedidos, tirar dúvidas, escolher consultas e preparar gravações. As rotas operacionais compartilham seus contratos de entrada e permissões com o chat. O modelo pode buscar registros, perguntar pelos campos que faltam e propor criações ou edições disponíveis no sistema. Pedidos de ajuda humana chegam à conta Master.

Nos cadastros com campos simples, o modelo pode abrir os campos do cadastro no próprio chat. O usuário preenche, revisa e confirma. A API valida e salva nessas etapas sem chamar o modelo novamente.

Configure `OPENAI_API_KEY` no `.env` local ou no ambiente privado da API. `OPENAI_MODEL` usa `gpt-6-luna` por padrão. A chave pertence somente ao servidor: nunca use prefixo `NEXT_PUBLIC_`, nunca a inclua no código ou em commits. Sem chave, as orientações revisadas continuam disponíveis.

O assistente enfileira chamadas que usam a mesma chave e respeita o prazo de espera informado pelo provedor. Se você habilitar um modelo de reserva em `OPENAI_FALLBACK_MODEL`, ele usa a mesma chave e responde em caso de falha temporária do principal. Erros de saldo ou de limite de gastos interrompem os dois modelos. Configure o teto mensal como limite rígido da própria chave no painel da OpenAI.

A integração envia à OpenAI a pergunta, a tela, até seis mensagens recentes, os recursos autorizados e os resultados necessários das consultas, com limites de tamanho e store: false. O servidor omite campos reservados, como números de CPF/CNPJ retornados pelas consultas. Os registros das planilhas são analisados localmente. Em arquivos com formato novo, a API envia os cabeçalhos e o contexto do pedido ao modelo para identificar as colunas.

O assistente revisa os campos das propostas com o usuário. Cada proposta expira em cinco minutos e só pode ser confirmada uma vez pela sessão que a recebeu. A execução usa as rotas originais do sistema, que conferem novamente a sessão, as permissões e as regras de negócio, com gravação auditada. O relatório de renda separa aluguel cobrado, recebimentos ligados às cobranças e valores alocados a itens de aluguel.

A planilha modelo de imóveis tem uma linha por cadastro. O usuário informa uma carteira ativa já existente, envia o arquivo preenchido e revisa nomes, endereços, tipos e erros. Se qualquer linha tiver erro, o lote inteiro fica bloqueado. Após confirmação, a API revalida o arquivo, verifica `imoveis:ler`, `imoveis:criar` e `carteiras:ler`, grava todos os imóveis em uma única transação e registra auditoria; linhas que repetem um imóvel existente também bloqueiam a importação.

A importação de pagamentos de obras aceita `.xlsx` de até 10 MB no formato histórico com colunas Data, Descrição, Valor, NF e RC. Ela mostra a obra, fornecedores, totais, linhas com problemas e abas excluídas. Apenas abas com pagamentos datados entram; abas sem data e linhas inválidas ficam fora ou bloqueiam o lote. O usuário confirma a prévia; a API confere novamente o arquivo, a obra e as permissões (`obras:ler`, `obras:editar`, `despesas:criar`, `despesas:pagar` e `fornecedores:criar`). A aplicação é auditada e protegida contra duplicação do mesmo arquivo para a mesma obra.

A cobertura do chat segue as operações publicadas pelas APIs. Em cadastros com campos simples, o modelo identifica o cadastro e pode mapear cabeçalhos diferentes dos modelos do sistema. A API valida todas as linhas preenchidas em arquivos XLSX de até 10 MB, sem limite separado por número de linhas. Para gravar o lote, confirme uma vez. O chat envia os registros em partes e mostra o progresso. O resultado informa as falhas por linha. Imóveis e pagamentos históricos de obras têm importadores próprios. Gestão de contas, permissões, configurações, retirada de registros e leitura de PDF/imagem ficam fora do chat operacional. O limite atual é de 12 mensagens de chat por minuto por usuário.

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
