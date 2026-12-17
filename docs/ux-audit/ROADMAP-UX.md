# Roadmap de melhorias de UX

**Origem:** Auditoria em docs/ux-audit/RELATORIO-UX.md<br>
**Data:** 10/12/2026<br>
**Escopo:** correções de interface e arquitetura de navegação/carregamento, preservando permissões, APIs, contratos, banco e regras financeiras atuais.

## Prioridade e estimativa

| Prioridade | Definição nesta auditoria |
|---|---|
| P0 | Falha crítica que impede tarefa central ou expõe ação indevida. Nenhum problema P0 foi confirmado na evidência disponível. |
| P1 | Corrigir antes de ampliar uso: autorização confusa, recuperação de conexão, falha transversal de carga ou acessibilidade AA. |
| P2 | Elevar eficiência, responsividade, escala e orientação do produto. |
| P3 | Oportunidades dependentes de pesquisa; não iniciar sem evidência de tarefa/volume. |

Esforço relativo: **baixo** (alteração localizada), **médio** (mais de uma página/componente ou estado compartilhado), **alto** (roteamento, carregamento por domínio ou reestruturação transversal). Não é uma estimativa de horas.

## P0 — Crítico ou impeditivo

**Nenhum achado P0 confirmado.** Reavaliar caso a validação de QA descubra que uma ação financeira pode ser registrada sem permissão, que o cálculo de uma apuração está incorreto ou que uma operação confirmada se perde.

## P1 — Alto impacto

### P1-01 — Alinhar a leitura de Rateios com a permissão rateios:ler

- [ ] Atualizar a condição de Financeiro disponível para contemplar rateios:ler.
- [ ] Usar rateios:ler na visibilidade da página e rateios:gerir nas ações de regras, distribuição, fechamento e correção.
- [ ] Conferir o resultado com perfis sem acesso, somente leitura, leitura de despesas sem leitura de Rateios e gestão de Rateios.

**Por que:** o catálogo e servidor usam rateios:ler, enquanto a navegação exige despesas:ler.<br>
**Experiência após a mudança:** cada usuário vê Rateios exatamente quando pode consultá-lo; controles de alteração aparecem somente para quem tem rateios:gerir.<br>
**Páginas/componentes:** app/page.tsx, app/components/access-management/permission-catalog.ts, app/finance-rateios-page.tsx. A política da API em server/rateios/rateios.routes.ts é a referência existente.<br>
**Esforço:** baixo/médio.<br>
**Riscos/dependências:** confirmar com o responsável se Rateios deve ser acessível sem despesas:ler. Manter o middleware da API como autoridade final. Não alterar permissões financeiras do servidor.<br>
**Validação:** iniciar sessão QA com cada perfil/código de permissão e comparar sidebar, página, ações e respostas autorizadas.<br>
**Critérios de aceite:** rateios:ler sozinho disponibiliza o módulo/página; despesas:ler sem rateios:ler não mostra a entrada; rateios:gerir habilita ações de alteração; endpoints continuam devolvendo 403 sem a permissão exigida.

### P1-02 — Recarregar dados ao restaurar conexão

- [ ] Fazer o evento online solicitar os dados novamente em vez de mudar diretamente para pronto.
- [ ] Preservar skeleton enquanto a nova consulta ocorre e manter erro recuperável se falhar.
- [ ] Distinguir resultado vazio confirmado pela API de falha de carregamento.

**Por que:** hoje handleOnline define contentState como pronto sem chamar loadRegistryData.<br>
**Experiência após a mudança:** depois de uma queda, o usuário sabe que a conexão retornou e vê os registros somente após nova resposta.<br>
**Páginas/componentes:** estado de conectividade e retryContent em app/page.tsx; ConnectionBanner, SystemError e AuthenticatedPageSkeleton.<br>
**Esforço:** baixo.<br>
**Riscos/dependências:** evitar duas cargas simultâneas por clique em tentar novamente e evento online; preservar o conteúdo anterior como desatualizado quando a consulta falhar, sem apresentá-lo como atualizado.<br>
**Validação:** em QA, simular perda da API e retorno; observar falha inicial, reconexão, nova carga, resposta vazia válida e erro persistente.<br>
**Critérios de aceite:** evento online inicia consulta; skeleton/indicador permanece até resposta; erro permanece visível se API falha; somente resposta válida vazia mostra estado vazio.

### P1-03 — Isolar estado de carga por domínio

- [ ] Separar loadRegistryData em consultas ligadas ao módulo/página ou grupos de dados que compartilham dependência.
- [ ] Representar sucesso/erro por domínio para que uma lista indisponível não esconda módulos saudáveis.
- [ ] Carregar dados de áreas menos frequentes quando forem acessadas, respeitando o cache e as permissões já existentes.

**Por que:** hoje a Promise.all inicial busca vários domínios e uma rejeição muda o estado global para erro.<br>
**Experiência após a mudança:** falha de um endpoint informa a área afetada e deixa tarefas sem relação disponíveis.<br>
**Páginas/componentes:** Workspace, loadRegistryData, contentState e loaders de dashboard, locações, financeiro e obras em app/page.tsx; registryService permanece como fonte.<br>
**Esforço:** alto.<br>
**Riscos/dependências:** coordenar dados compartilhados entre indicadores e filtros; evitar requisições duplicadas, cache desatualizado e estados divergentes.<br>
**Validação:** em QA, fazer cada grupo responder devagar, vazio, erro e sucesso enquanto outros grupos estão disponíveis; comparar tempo de primeira interação.<br>
**Critérios de aceite:** uma falha em Obras não impede leitura de Contratos; erro aparece junto da área afetada; demais páginas mantêm dados autorizados; usuário pode tentar novamente a área que falhou.

### P1-04 — Completar gestão de foco nos diálogos de Logs e Migrações

- [ ] Migrar os drawers de detalhe para ModalPortal e useModalFocus, ou aplicar o mesmo contrato compartilhado.
- [ ] Levar foco ao título/primeiro controle na abertura, conter Tab e Shift+Tab, fechar com Escape quando permitido e devolver foco ao botão Detalhes.
- [ ] Manter o workspace inert e a rolagem de fundo bloqueada enquanto o drawer modal estiver aberto.

**Por que:** ambos declaram aria-modal=true; o drawer de Logs não usa o foco compartilhado e o de Migrações só trata Escape.<br>
**Experiência após a mudança:** teclado e leitor de tela permanecem no contexto que está aberto; ao fechar, o usuário continua de onde partiu.<br>
**Páginas/componentes:** app/components/logs/logs-page.tsx, app/components/migrations/migrations-page.tsx, app/modal-portal.tsx e app/confirm-dialog.tsx.<br>
**Esforço:** baixo/médio.<br>
**Riscos/dependências:** evitar conflito com drawers aninhados e com o retorno de foco do overlay.<br>
**Validação:** abrir ambos os detalhes por teclado; percorrer Tab/Shift+Tab; testar Escape/backdrop; fechar e confirmar retorno ao acionador com leitor de tela.<br>
**Critérios de aceite:** nenhum foco alcança o workspace encoberto; o foco inicial é anunciado; Escape e fechar funcionam; foco retorna ao item que abriu o painel.

### P1-05 — Corrigir contraste de conteúdo normal em Logs

- [ ] Ajustar cores dos cabeçalhos, rótulos e textos secundários para contraste mínimo de 4,5:1.
- [ ] Aplicar a mesma conferência a mensagens de estado e níveis de log, sem codificar informação somente por cor.
- [ ] Registrar pares medidos em uma verificação de acessibilidade visual.

**Por que:** exemplos medidos no CSS resultam em 3,71:1, 3,21:1 e 3,13:1 para texto normal.<br>
**Experiência após a mudança:** cabeçalhos e metadados ficam legíveis sem exigir zoom ou esforço excessivo.<br>
**Páginas/componentes:** estilos de .logs-table-wrap e .logs-detail-body em app/globals.css.<br>
**Esforço:** baixo.<br>
**Riscos/dependências:** preservar o significado de aviso, erro e sucesso; verificar sobre cada fundo real, não apenas a cor isolada.<br>
**Validação:** calcular contraste após alteração e conferir captura com zoom 200%, tema/fundo real e estados de auditoria/técnicos.<br>
**Critérios de aceite:** cada texto normal medido atinge pelo menos 4,5:1; foco, status e texto não dependem apenas de matiz; nenhum dado ou coluna é removido.

## P2 — Experiência, consistência e escala

### P2-01 — Adicionar URL e histórico às telas principais

- [ ] Definir URLs estáveis para Visão geral, Contratos, Cobranças, Contas a pagar, Fluxo de caixa, Rateios, Obras e Relatórios.
- [ ] Adicionar suporte de Voltar/Avançar e de carregamento direto da rota.
- [ ] Preservar filtros importantes na query string ou no estado da tela; limpar quando o usuário pedir.
- [ ] Guardar acesso direto por permissão e restaurar o destino válido para o perfil.

**Por que:** o workspace guarda módulo/página somente em estado e zera filtros a cada navegação.<br>
**Experiência após a mudança:** usuário pode compartilhar uma referência de tela, atualizar sem perder contexto e voltar à consulta anterior.<br>
**Páginas/componentes:** app/page.tsx, navegação compartilhada e configuração de rotas em app/.<br>
**Esforço:** alto.<br>
**Riscos/dependências:** escolher estrutura compatível com Vinext/Next, compatibilidade do refresh em produção, dados sensíveis em URL e drawers abertos. Nunca colocar credenciais ou conteúdo confidencial em parâmetros.<br>
**Validação:** navegar por sidebar, abrir detalhes, voltar/avançar, atualizar, abrir URL em nova sessão e tentar URL sem permissão.<br>
**Critérios de aceite:** endereço reflete página e módulo; refresh restaura rota permitida; browser back/forward acompanha o fluxo; filtro escolhido permanece ou pode ser limpo; usuário sem permissão não carrega a página por URL.

### P2-02 — Melhorar leitura de Logs e Migrações em telas estreitas

- [ ] Registrar quais colunas e ações são essenciais para identificar um item em viewport estreito.
- [ ] Criar apresentação em cartões/lista sob 640 px, ou adotar tabela com identificação fixa e indicação de rolagem lateral.
- [ ] Dar ao container rolável nome acessível e foco por teclado caso a tabela permaneça.

**Por que:** Logs e Migrações mantêm tabelas de 900 px ou mais com overflow horizontal.<br>
**Experiência após a mudança:** usuário identifica situação, evento/origem e ação principal sem percorrer várias telas para os lados.<br>
**Páginas/componentes:** app/components/logs/logs-page.tsx, app/components/migrations/migrations-page.tsx e app/globals.css.<br>
**Esforço:** médio.<br>
**Riscos/dependências:** a visualização compacta deve preservar Request ID, data, entidade/origem e status; não ocultar contexto necessário para auditoria.<br>
**Validação:** capturar e percorrer em 360, 390 e 768 px com textos longos, request IDs e ações disponíveis.<br>
**Critérios de aceite:** sem overflow horizontal da página inteira; todas as colunas essenciais alcançáveis; ação de detalhe identificada e operável por toque/teclado.

### P2-03 — Validar escala das listas antes de escolher paginação

- [ ] Medir volume real por módulo e tempo de resposta/carregamento em instalações representativas.
- [ ] Rodar cenário de 200 e 1.000 registros nas listas principais.
- [ ] Escolher paginação, busca remota ou virtualização somente onde houver degradação medida.

**Por que:** o workspace carrega listas completas e as páginas as percorrem localmente; Logs é a lista com paginação explícita.<br>
**Experiência após a mudança:** contagem, filtros e navegação continuam previsíveis mesmo em bases maiores.<br>
**Páginas/componentes:** registryService e listas de Carteiras, Imóveis, Unidades, Locatários, Contratos, Cobranças, Despesas e Obras.<br>
**Esforço:** médio/alto, condicionado à medição.<br>
**Riscos/dependências:** não alterar contrato ou API sem medir; preservar totais e filtros ao paginar.<br>
**Validação:** comparar tempo até primeira interação, tempo de busca e rolagem em 200/1.000 itens, com nome curto/longo.<br>
**Critérios de aceite:** encontrar item por busca/filtro, ver quantidade total e mudar página sem perder critérios; nenhuma lista é limitada silenciosamente.

### P2-04 — Atualizar o mapa funcional e as referências de runtime

- [ ] Corrigir MAPEAMENTO-FUNCIONAL-E-DADOS-MOCKADOS.md para descrever React/Vinext, app/, registryService e API Hono que estão ativos.
- [ ] Rotular seções históricas como referência arquivada e incluir data/versão validada.
- [ ] Atualizar a tabela de rotas/permissões e apontar para os componentes ativos.

**Por que:** o documento atual chama app/ de implementação inativa e descreve Angular como runtime oficial, enquanto README.md e package.json apontam React/Vinext + Hono.<br>
**Experiência após a mudança:** time de produto, desenvolvimento e QA parte do mesmo inventário.<br>
**Páginas/componentes:** documentação funcional, README.md, DESIGN.md e código fonte correspondente.<br>
**Esforço:** baixo.<br>
**Riscos/dependências:** não apagar histórico útil; validar com responsável técnico o que ainda é legado.<br>
**Validação:** alguém sem contexto anterior consegue localizar a entrada, tela, serviço e permissão de cada módulo usando o mapa.<br>
**Critérios de aceite:** nenhum caminho descrito como runtime ativo aponta a um app inexistente; rotas e permissões conferem com os arquivos atuais.

### P2-05 — Decidir o destino das rotas de protótipo

- [ ] Confirmar se /prototipo-email e /prototipos-notificacoes devem existir em build final.
- [ ] Se internas, aplicar a mesma política de acesso/publicação definida para materiais de design; manter o trabalho de prototipação em ambiente adequado.
- [ ] Se públicas por decisão de produto, adicionar explicação clara de que a página é uma prévia e um caminho para o fluxo oficial.

**Por que:** páginas com nome de protótipo estão na árvore de rotas, fora da navegação principal.<br>
**Experiência após a mudança:** usuários não confundem proposta visual com ferramenta operacional.<br>
**Páginas/componentes:** app/prototipo-email/page.tsx, app/prototipos-notificacoes/page.tsx e configuração de release.<br>
**Esforço:** baixo/médio.<br>
**Riscos/dependências:** decisão do responsável do produto antes de restringir, mover ou retirar a rota.<br>
**Validação:** verificar build publicado como usuário final e como equipe autorizada; confirmar destino ao abrir URL direta.<br>
**Critérios de aceite:** rotas se comportam conforme a decisão registrada; nenhuma alteração remove protótipo sem autorização do responsável.

## P3 — Oportunidades futuras

### P3-01 — Atalhos e visões salvas para tarefas frequentes

- [ ] Acompanhar quais filtros e páginas são revisitados com maior frequência e quais buscas são refeitas após abrir um detalhe.
- [ ] Observar tarefas de operadores iniciantes e avançados antes de desenhar atalhos, favoritos ou visões salvas.
- [ ] Prototipar somente o atalho que demonstrar redução clara de passos e testar com pessoas que executam a tarefa.

**Por que:** pode reduzir repetição diária, mas ainda não há telemetria ou pesquisa que indique quais tarefas merecem personalização.<br>
**Experiência após a mudança:** as ações recorrentes ficam mais rápidas sem adicionar um novo menu de ferramentas pouco usado.<br>
**Páginas/componentes:** sidebar, workspace e filtros das listas mais usadas, após validação.<br>
**Esforço:** médio.<br>
**Riscos/dependências:** não presumir que frequência equivale a valor; manter acessibilidade e isolamento de permissões em visões salvas.<br>
**Validação:** comparar tarefa atual e protótipo com usuários reais, registrando passos, conclusão e erros antes de decidir implementar.<br>
**Critérios de aceite:** usuários completam tarefa recorrente com menos repetição sem perder clareza sobre filtros ativos, escopo e permissões.

## Ordem recomendada para execução

1. P1-01 a P1-05: corrigir visibilidade de Rateios, reconexão, isolamento de carga, foco e contraste.
2. P2-01: planejar URLs/histórico junto com preservação de filtros.
3. P2-02: ajustar tabelas administrativas para celular.
4. P2-03: medir volumes e só então selecionar estratégia de paginação.
5. P2-04 e P2-05: alinhar documentação e decidir o status das rotas de protótipo.
6. P3-01: validar pesquisa de tarefas recorrentes antes de construir atalhos.

## Verificação de conclusão

Para cada cartão acima, registrar arquivos alterados, evidência antes/depois, validação por perfil e viewport, resultados observados e eventuais desvios. Não marcar como concluído por apenas compilar: critérios de aceite devem ser reproduzidos na interface QA. Manter os cálculos, permissões da API, anexos, histórico financeiro e regras de negócio existentes.
