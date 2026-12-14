# Homologação da expansão — Etapa 9

**Data:** 30/11/2026  
**Ambiente:** QA local (`http://127.0.0.1:5173`)  
**Situação:** validação técnica aprovada; aceite e publicação pendentes.

## Verificações automatizadas

| Verificação | Resultado |
| --- | ---: |
| Suíte da API | 180/180 aprovados |
| Suíte do cliente | 45/45 aprovados |
| Suíte do banco de dados | 31/31 aprovados |
| Suíte geral após build | 24/24 aprovados |
| Typecheck da API, interface e banco | Aprovados |
| `git diff --check` | Sem erros de whitespace |

O build e a suíte geral foram executados pelo Git Bash instalado na máquina, pois o comando padrão não encontra `bash` no `PATH` do PowerShell.

## Fluxos conferidos em QA

- Acesso e carregamento do painel com dados de teste.
- Consulta de despesas e dados do Financeiro.
- Tela de apuração de rateios e relatório de resultado por imóvel/unidade.
- Configurações de notificações e pré-visualização dinâmica do resumo diário.
- Os fluxos financeiros foram apenas consultados; não foram gravadas baixas, recebimentos ou fechamentos pela navegação manual, nem enviados e-mails.

Na apuração de novembro/2026 do banco de QA, foram exibidos **R$ 5.220,00 recebidos**, **R$ 645,00 pagos** e **R$ 4.575,00 de resultado**. A distribuição está em **R$ 0,00**, pois existem **cinco regras de participação pendentes**; o sistema bloqueou corretamente o fechamento. O relatório por imóvel/unidade também indicou regras incompletas.

O banco de QA estava nas migrações 0022 antes da validação. Foram aplicadas as migrações 0023 e 0024 exclusivamente ao arquivo `.data/locacoes-qa.sqlite`, após backup em `.data/locacoes-qa.sqlite.etapa9-20261130.bak`.

## Ajuste feito durante a homologação

Os testes apontaram que o importador de contratos ainda esperava o modelo anterior, sem aluguel individual por unidade. O importador agora atribui o total diretamente quando o contrato tem uma única unidade, preserva valores não informados como incompletos e exige a divisão explícita para contratos com várias unidades. A divisão ambígua não é estimada. Os testes de regressão foram atualizados para o modelo vigente.

## Pendências para concluir o aceite

1. **API bancária:** continua fora do escopo homologado e aguarda o cliente obter do banco a API, documentação e credenciais.
2. **Rateios em QA:** completar as cinco regras e repetir a apuração, o fechamento mensal e a consulta ao histórico de versões.
3. **Publicação e acesso real:** não foram publicados artefatos nem conferidas permissões no ambiente publicado; esta validação foi local.
4. **Aceite:** registrar aprovação do usuário e o canal de suporte definido para a operação.

Assim, a etapa está **tecnicamente validada em QA**, mas a expansão não deve ser marcada como totalmente homologada até resolver essas pendências e obter o aceite.
