# Auditoria de usabilidade — Locações & Recebíveis

**Data:** 10/12/2026<br>
**Escopo:** interface ativa do repositório, arquitetura frontend, fluxos principais, permissões, padrões de interação, estados, responsividade, acessibilidade e documentação funcional.<br>
**Limite:** diagnóstico e planejamento. Nenhum código de produção, API, banco de dados ou regra de negócio foi alterado.

## 1. Resumo executivo

O produto tem uma base de experiência consistente para uso operacional: navegação por módulos, filtros por domínio, listas que oferecem cartões ou tabelas em algumas áreas, formulários guiados, estados de carregamento e vazio, confirmação de descarte, retorno de foco em parte dos diálogos e documentação de uma direção visual aprovada. A aplicação também preserva regras de negócio financeiras na interface e no servidor.

O maior risco imediato está na diferença entre as permissões de leitura de Rateios declaradas no catálogo e as usadas pela navegação. Dois riscos transversais podem fazer uma instalação parecer sem dados: o retorno da conexão muda o estado para “pronto” sem recarregar, e a primeira carga da aplicação agrupa diversos domínios em uma única Promise.all. Foram encontrados ainda dois problemas objetivos de acessibilidade no painel de Logs: foco não contido em diálogos marcados como modais e texto normal abaixo de 4,5:1 de contraste.

Não foi confirmado nenhum problema P0 impeditivo. A prioridade sugerida é corrigir primeiro autorização de Rateios, recuperação de conexão, isolamento dos carregamentos e os dois pontos de acessibilidade. Depois, tratar navegação por URL, estado de filtros, listas móveis e documentação desatualizada. Não é necessário redesenhar o produto.

Os problemas de permissão, estado de conexão, carregamento, foco e contraste estão confirmados no código. O navegador local permitiu observar apenas acesso e solicitação de cadastro, incluindo validação de campos vazios. Como a API local não estava em execução, não foi possível entrar em uma sessão autenticada e observar visualmente os módulos operacionais nesta auditoria. As avaliações desses módulos são rastreamentos de código, não resultados de teste com usuários.

## 2. Método, evidências e limites

### Como foi feita a análise

- Inspeção da árvore ativa em app/, componentes compartilhados, serviços de API, catálogo e middleware de permissões, estilos, README.md, DESIGN.md, MAPEAMENTO-FUNCIONAL-E-DADOS-MOCKADOS.md e registros de homologação disponíveis.
- Rastreamento da navegação, das condições de permissão e dos caminhos entre páginas, drawers, modais e chamadas de serviço. A tela não foi classificada apenas pelo nome do componente.
- Inspeção visual manual no navegador local das rotas / e /criar-conta em viewport estreito, com aproximadamente 480 px de largura. Foram acionados somente os envios vazios de login e cadastro, que são validados localmente e não enviam dados.
- A aplicação Vite respondeu em localhost:5173. A API não estava ouvindo em localhost:3001; portanto, não foram digitadas credenciais, não foi aberta sessão, nem foram executadas operações financeiras, administrativas ou de gravação.
- O registro HOMOLOGACAO-ETAPA-9-2026-11-30.md descreve verificações anteriores de QA. Ele foi tratado como evidência histórica documentada, não como validação repetida nesta auditoria.

### Classificação da evidência

| Marca | Significado |
|---|---|
| Confirmado por código | Comportamento ou condição observável diretamente nos arquivos indicados. A execução real ainda pode depender de dados, perfil ou ambiente. |
| Confirmado visualmente | Visto no navegador local nesta auditoria. Limitado a acesso e cadastro em viewport estreito. |
| Hipótese | Risco plausível que depende de volume de dados, perfil, implantação, dispositivo ou validação humana. Não é apresentado como resultado de usuário. |
| Histórico | Anotação de execução em documento anterior, não repetida nesta auditoria. |

As imagens do navegador foram inspecionadas durante a sessão e não foram salvas como arquivos no repositório. Não foram conduzidas entrevistas, testes moderados, análise de telemetria ou medição de tempos reais.

## 3. Arquitetura, rotas e fluxo de dados

| Camada | Implementação observada | Consequência para a experiência |
|---|---|---|
| Runtime de interface | React 19 e Vinext/Vite, com estrutura de arquivos App Router do Next. README.md descreve uma interface React que consome API Hono. | A tela raiz é um workspace único; páginas operacionais são estados internos do shell. |
| Rotas de produto | / controla acesso e workspace; /criar-conta solicita acesso. As páginas de Logs, Obras, Rateios, Relatórios e demais módulos são valores do tipo Page em app/page.tsx, selecionados por estado React. Não foi encontrado suporte de navegação por histórico, query string ou URL para essas páginas. | Não há link direto ou favorito por tela operacional. Recarregar não restaura a página interna; Voltar/Avançar do navegador não acompanha a navegação do sidebar. |
| Rotas de protótipo | /prototipo-email e /prototipos-notificacoes existem na árvore de páginas. Não aparecem no sidebar principal. | É necessário confirmar se são rotas intencionais para uma implantação final. |
| Sessão e acesso | SessionGate e LoginView controlam a autenticação; registro público entra como solicitação pendente de aprovação. | O caminho de acesso inicial é distinto do workspace autenticado. |
| Navegação autenticada | Sidebar com seletor de módulo, grupos expansíveis, versão recolhida, overlay móvel e breadcrumb informativo. O breadcrumb é composto por texto, não por links. | O usuário tem orientação visual e acesso ao menu, mas a trilha não serve como retorno contextual. |
| Dados | app/page.tsx chama registryService; app/services/api-client.ts e serviços especializados acessam a API Hono. A API persiste no SQLite com Drizzle, conforme README.md. | A tela depende dos serviços autorizados; não é um protótipo com estado local, apesar do mapeamento antigo dizer isso. |
| Carregamento | Na montagem, loadRegistryData busca listas de vários domínios em paralelo, condicionadas pelas permissões. Se alguma requisição rejeitar, o estado compartilhado passa a erro. | Domínios independentes podem ficar indisponíveis juntos; a aplicação também faz trabalho de dados antes de o usuário abrir alguns módulos. |
| Identidade visual | DESIGN.md registra decisões aprovadas para acesso, painel, fluxo de caixa, Rateios, obras, relatórios e e-mails. app/globals.css combina tokens semânticos globais e tokens locais de página. | A direção aprovada pode ser mantida. A auditoria recomenda corrigir estados, contraste e consistência antes de qualquer redesign. |

### Conexões entre módulos

Fluxo operacional mais frequente: Carteiras → Imóveis → Unidades e Locatários → Contratos → Cobranças → Recebimentos ou Negociações → Relatórios.

Despesas e pagamentos alimentam Contas a pagar, Fluxo de caixa e Rateios. Obras conectam imóveis/unidades a planejamento, equipe, fornecedores, sócios, aportes, pagamentos, documentos e financeiro da obra. A página de Relatórios e exportações combina os dados autorizados dos módulos de origem; as configurações de e-mail selecionam os assuntos que compõem o resumo diário.

## 4. Perfis, permissões e usuários

O servidor distingue Master, Gestor e Usuário. O Master é único. O Gestor pode administrar usuários que criou e concede somente permissões que já possui; apenas o Master pode criar gestores e aprovar novas solicitações de acesso. Usuários podem receber permissões por recurso, ação e módulo. A autorização efetiva também é validada no servidor, e a interface esconde páginas e ações conforme o conjunto recebido na sessão.

Fontes: server/users/access.service.ts, server/permissions/permissions.service.ts, server/permissions/authorize.middleware.ts e app/components/access-management/permission-catalog.ts.

**Divergência confirmada:** o catálogo oferece Rateios com rateios:ler e rateios:gerir, e os endpoints de leitura exigem rateios:ler. A página do frontend e a disponibilidade do módulo Financeiro usam despesas:ler como condição de leitura de Rateios. O detalhe está registrado como UX-02.

## 5. Inventário e avaliação por módulo

| Área e telas | Objetivo e conexões | Avaliação fundamentada no código |
|---|---|---|
| Acesso e solicitação de conta | Entrar no painel; solicitar cadastro; aguardar aprovação de Master. | Em inspeção visual, a tela estreita empilha imagem e formulário, sem rolagem horizontal observada. Envio vazio mostra erros por campo e foca o primeiro campo inválido. Não foi possível validar credenciais, recuperação de sessão ou resposta da API. |
| Locações — Visão geral | Ler ocupação, contratos, recebíveis, vencidos e despesas; abrir o módulo relacionado a partir de indicadores. | Os indicadores e listas de prioridade são acionáveis e conduzem a páginas de origem. A composição segue a direção de “Pulso do caixa” documentada. Dados dependem da carga geral do workspace e não foi possível conferir o recorte na interface autenticada. |
| Patrimônio — Carteiras, Imóveis e Unidades | Cadastrar e localizar a estrutura que alimenta contratos e obras. | Há busca, filtros por carteira e, em Imóveis/Unidades, alternância entre cartões e tabela. Estados vazios diferenciam base vazia de busca sem resultado e podem oferecer limpeza de filtros. O carregamento não mostra paginação centralizada; efeito de grandes bases é hipótese. |
| Locação — Locatários e imobiliárias | Manter cadastro, contato, documentos e associação entre locatários, imobiliárias e contratos. | Busca e filtros por vínculo/imobiliária aparecem em Locatários; a lista oferece cartões e tabela. Cadastro de imobiliária é separado por diálogo. A diferença de estrutura em relação às demais telas deve ser verificada em tablet e teclado. |
| Locação — Contratos | Criar/consultar vigência, imóvel, unidades, locatário e valores; abrir cobranças relacionadas. | O cadastro é um assistente com progresso e validação por etapa. A seleção de contrato origina cobranças. Navegação interna sem URL dificulta compartilhar uma consulta ou retomar após recarga. |
| Recebíveis — Cobranças, recebimentos e negociações | Filtrar cobranças, registrar recebimento alocado e formalizar negociação. | A lista combina busca, carteira e situação; o painel de cobrança oferece entrada para recebimento e negociação. Os diálogos têm validação e feedback de salvamento. A interface foi rastreada por código, sem gravação ou teste ao vivo. |
| Financeiro — Contas a pagar | Localizar despesas por situação/categoria, ordenar, consultar histórico, registrar pagamento e estorno com motivo. | A tela inclui filtros e ordenação explícita; o detalhe apresenta histórico de pagamentos e distingue pagamento, estorno e baixa estornada. A reversão exige justificativa, o que ajuda recuperação e auditoria. O volume total de itens não foi validado. |
| Financeiro — Fornecedores | Consultar e cadastrar fornecedores compartilhados com despesas e obras. | A separação favorece leitura do cadastro e liga a visão de fornecedores às obras. O formulário e os resultados precisam ser observados com uma conta autenticada para confirmar mensagens de erro e vazio. |
| Financeiro — Fluxo de caixa | Analisar saldo realizado/projetado, entradas, saídas e vencimentos; abrir registros de origem. | A direção visual aprovada prioriza panorama e navegação para cobranças/despesas. A atualização usa as APIs de origem. Falha ou lentidão de uma fonte pode afetar os totais do painel; precisa de validação com conexão lenta e falha parcial. |
| Financeiro — Rateios | Consultar apuração por competência, manter regras, distribuir despesas, emitir demonstrativos e fechar/corrigir versões. | A apuração explica receitas, despesas, resultado, pendências e saldos; bloqueia o fechamento quando há pendências; o histórico preserva versões e correções pedem motivo. É o domínio mais sensível à divergência de permissão UX-02. |
| Obras — Visão geral e lista | Priorizar obras, compromissos e ações; buscar, ordenar e abrir obras. | Visão geral tem destinos para suas áreas de detalhe; lista tem critérios de ordenação e alternância cartão/tabela. O resultado de muitas obras e de nomes extensos precisa de verificação visual prática. |
| Obras — Cadastro e detalhe | Criar/editar planejamento; consultar pagamentos, fornecedores, sócios/aportes e equipe. | Cadastro valida etapas, datas e valores e apresenta erros junto dos campos. Detalhe agrupa atividades em abas, com painéis específicos e ações contextuais. A quantidade de abas e a navegação entre telas internas devem ser observadas em uma sessão real. |
| Documentos — Relatórios e exportações | Escolher relatório, definir critérios, conferir amostra e gerar PDF ou Excel com dados autorizados. | O fluxo guiado de três etapas e as notas de cálculo estão definidos em DESIGN.md; há documentos indisponíveis por permissão. É uma boa proteção contra exportação ambígua, mas os critérios e o preview não foram percorridos no browser desta auditoria. |
| Configurações — Notificações por e-mail | Selecionar horário/fuso e assuntos; pré-visualizar conteúdo e salvar preferências. | O design documenta prévia, estado de salvamento, erros recuperáveis e usuário destinatário. A configuração aparece globalmente no sidebar quando o usuário tem permissões de recebíveis. A operação real depende de API e não foi repetida. |
| Administração — Usuários e permissões | Buscar contas, filtrar por perfil/status, aprovar solicitações, alterar nível/acessos, ativar ou inativar e redefinir senha. | Lista e painel de detalhe separam encontrar a conta e editar seus acessos; há indicação de solicitações pendentes. A matriz é extensa e a consequência dos conjuntos de permissão merece avaliação com tarefas de Master e Gestor. |
| Administração — Logs e auditoria | Filtrar trilha de auditoria ou logs técnicos e abrir detalhe de evento. | Request ID, evento, entidade/endpoint, nível e intervalo de datas apoiam investigação. A tabela possui paginação. O drawer de detalhes declara modal, mas não aplica a gestão de foco compartilhada; há texto abaixo do contraste AA. |
| Administração — Migrações e dados incompletos | Encontrar divergências da pré-importação, filtrar, consultar origem e resolver pendências. | Métricas, separação de abertas/resolvidas, filtros e detalhe com origem ajudam explicar por que algo está incompleto. A tabela e o drawer precisam de conferência móvel e de teclado; o modal não retém foco. |
| Rotas de protótipo | Exibir protótipos de notificação e de e-mail com dados ilustrativos. | São páginas registradas na árvore app/, sem acesso pelo sidebar. A existência em build final não foi confirmada; decidir com responsável do produto antes de recomendar qualquer remoção ou proteção. |

## 6. Padrões transversais de interação

| Elemento | Padrão encontrado | Avaliação |
|---|---|---|
| Navegação | Sidebar por módulo e grupo; breadcrumb; menu móvel em overlay. | A orientação visual é boa. Tela operacional não tem URL própria e breadcrumb não é acionável. |
| Busca e filtros | Busca por texto, carteira, status, vínculo, categoria e datas em módulos específicos. Contas a pagar e Obras têm ordenação identificável. | Filtros se adaptam ao contexto, mas critérios são zerados ao mudar de página. Nem todas as listas oferecem ordenação ou paginação visível. |
| Listas e tabelas | Algumas entidades têm alternância entre cartões e tabela; Logs tem paginação; páginas administrativas usam tabela de rolagem horizontal. | Oferecer cartão atende consulta rápida. Em Logs e Migrações, a tabela larga continua sendo a principal visualização em telas pequenas. Não foi validado o comportamento com 200 itens. |
| Formulários | Rótulos visíveis, assistentes de etapas, erros inline, validação e proteção contra descarte em parte dos formulários. | O padrão ajuda reduzir erro em cadastros longos. A tela de login/cadastro confirmou erro local e foco no primeiro campo; outros formulários aguardam teste com API. |
| Estados | Skeleton de carregamento, erro de carga com tentar novamente, aviso de offline, vazios com ação, toast de sucesso anunciado como status. | Cobertura melhor que uma tela sem feedback. O tratamento de reconexão quebra o próprio estado de erro e pode transformar falta de dados em vazio aparente. |
| Diálogos | ModalPortal aplica inert ao fundo; useModalFocus cuida de foco inicial, Tab, Escape e retorno. Há modais customizados em Logs/Migrações. | Acessibilidade é inconsistente entre os componentes compartilhados e os dois detalhes administrativos. |
| Teclado e semântica | Rótulos, aria-invalid, aria-current, botões nomeados, focus-visible global e foco gerenciado em vários formulários. | Pontos positivos verificáveis. Permanecem exceções de foco em modal e contraste insuficiente em conteúdo de Logs. |
| Responsividade | Sidebar vira overlay até 900 px; propriedades, unidades, locatários, contratos e obras oferecem cartões; várias tabelas rolam horizontalmente. | Existem estratégias móveis, mas precisam ser verificadas por tela e nos breakpoints 360, 390, 768 e 1440 px. A inspeção visual foi limitada ao login/cadastro em tela estreita. |

## 7. Jornadas principais: atual e proposta

As jornadas abaixo foram reconstruídas a partir dos handlers, componentes e serviços. “Atual” descreve o caminho modelado no código, não uma sessão de usuário observada.

| Objetivo | Caminho atual e feedback previsto | Dúvida/atrito identificado | Caminho recomendado após as correções |
|---|---|---|---|
| Solicitar conta e receber acesso | / → Criar conta → preencher nome, e-mail e senhas → validar → solicitar → aguardar aprovação de Master. O cadastro mostra erros por campo e mensagem de solicitação recebida. | O que acontecerá foi comunicado. A resposta real da API não foi testada nesta sessão. | Manter o fluxo; confirmar mensagens em falha de rede, e-mail duplicado e aprovação; manter a explicação de que o acesso depende de análise. |
| Criar contrato e acompanhar o primeiro recebível | Carteiras/Imóveis/Unidades e Locatários → Contratos → assistente por etapas → abrir cobrança gerada ou criar cobrança → registrar recebimento ou negociação. | São vários cadastros relacionados; as listas dependem de nome/vínculo correto. Uma recarga perde o destino da tela e os filtros. | Preservar os vínculos e regras; orientar seleção contextual de imóvel/unidades no formulário; permitir URL retomável para Contratos e Cobranças e mostrar claramente o vínculo de origem. |
| Pagar despesa e revisar estorno | Financeiro → Contas a pagar → buscar/filtrar/ordenar → abrir despesa → registrar pagamento → consultar histórico → escolher estorno → informar motivo. | O caminho é coerente e auditável. Mensagens de erro e prevenção de clique repetido precisam de execução real. | Manter o histórico e justificativa; garantir estado pendente/busy, mensagem recuperável e confirmação clara após pagamento/estorno. |
| Fechar apuração mensal | Financeiro → Rateios → competência → conferir totais e pendências → corrigir regra/alocação → fechar → consultar histórico; correção cria nova versão com motivo. | A tela não deve aparecer para perfis incompatíveis; atualmente a navegação usa uma permissão diferente da API. | Disponibilizar a página com rateios:ler, ações de alteração/fechamento com rateios:gerir e explicar a pendência junto da ação para resolvê-la. |
| Consultar obra e controlar compromissos | Obras → visão geral ou lista → localizar/ordenar → abrir detalhe → navegar por pagamentos, fornecedores, sócios/aportes e equipe. | O browser back não acompanha o caminho; sem URL, a obra aberta não pode ser retomada nem compartilhada. | Manter o resumo e as abas; adicionar rota copiável por obra/aba e preservar o retorno à busca anterior. |
| Gerar demonstrativo | Documentos → Relatórios e exportações → escolher documento → escolher filtros → revisar amostra/critério → selecionar PDF/Excel → baixar. | O fluxo guia e a amostra ajudam; não foi possível comprovar o comportamento de download, erro ou ausência de permissão na sessão local. | Manter três etapas; tornar explícitos o filtro aplicado, a quantidade incluída e o arquivo pronto; validar amostra e arquivo contra os mesmos critérios. |

## 8. Problemas, evidências e recomendações

| ID e título | Módulo, fluxo e arquivos | Comportamento atual e evidência | Impacto e princípio de UX | Gravidade e frequência estimada | Recomendação e complexidade | Dependências, riscos e confiança |
|---|---|---|---|---|---|---|
| UX-01 — Permissão de Rateios diverge entre menu e API | Financeiro → Rateios. app/page.tsx:130–132 e 644–647; app/finance-rateios-page.tsx; app/components/access-management/permission-catalog.ts; server/rateios/rateios.routes.ts:14–31. | O catálogo e a API exigem rateios:ler; o menu exige despesas:ler. O módulo Financeiro só é considerado acessível por despesas:ler ou fornecedores:ler. Portanto, um usuário com somente rateios:ler não chega à página; um usuário com despesas:ler sem rateios:ler pode ver a entrada e receber negativa do endpoint. | Bloqueia uma tarefa autorizada ou cria um caminho que termina em erro 403. Nielsen: prevenção de erros, consistência e visibilidade de disponibilidade. | Alta; recorrente para perfis com conjuntos divergentes. | Usar rateios:ler para exibir Rateios e para considerar o módulo acessível; manter rateios:gerir nas ações de alteração e fechamento. Esforço baixo/médio. | Confirmado por código; resultado visual/end-to-end depende de perfil real. Preservar enforcement no servidor. |
| UX-02 — Reconexão apresenta estado pronto sem buscar novamente | Estado global de dados. app/page.tsx:762–776 e 907–911. | O evento online faz setContentState("ready") e não chama loadRegistryData. Só o botão Tentar novamente chama retryContent e dispara a carga. Se a carga inicial falhou e a conexão retorna, o erro some antes de haver dados atualizados. | Pode transformar indisponibilidade em listas vazias ou em dados antigos, levando a interpretação operacional errada. Nielsen: visibilidade do estado do sistema e prevenção de erro. | Alta; ocorrência eventual por instabilidade, impacto alto quando se tenta operar após a queda. | Ao voltar online, executar uma nova carga e manter skeleton/erro até resposta; não usar estado vazio para representar falha. Esforço baixo. | Confirmado por código; verificar com desligamento/retorno de rede antes de aceitar. |
| UX-03 — Uma falha de API pode bloquear domínios não relacionados | Carga inicial do workspace. app/page.tsx:667–718, especialmente a Promise.all de listagens e a captura global do erro. | Várias listas de locações, financeiro e obras são solicitadas juntas. Uma falha rejeita o conjunto; o conteúdo muda para erro e a tela principal mostra erro de carregamento. | Um problema isolado pode impedir tarefas de outros módulos; o usuário perde contexto sobre qual dado está indisponível. Nielsen: robustez diante de erros e correspondência entre falha e consequência. | Média/alta; cada acesso faz a carga; a interrupção acontece quando qualquer endpoint falha. | Carregar por módulo/página e aplicar estado independente por domínio; preservar áreas saudáveis. Esforço médio/alto. | Confirmado por código; medir duração e falha parcial em QA. Cuidado com duplicação, cache desatualizado e permissões existentes. |
| UX-04 — Detalhes de Logs e Migrações declaram modal sem controlar foco | Administração → Logs e auditoria / Migrações. app/components/logs/logs-page.tsx:74; app/components/migrations/migrations-page.tsx:83–105. Contraste com app/confirm-dialog.tsx:62–86 e app/modal-portal.tsx:10–31. | Os drawers usam role=dialog e aria-modal=true, mas não usam o foco compartilhado, não prendem Tab ao painel e não tornam o workspace inert. Em Logs, ao abrir, o foco pode permanecer no botão por baixo do drawer; em Migrações, Escape fecha, mas não há retorno de foco explícito. | Usuário de teclado/leitor de tela pode navegar para a página encoberta enquanto o modal afirma que ela está inativa. WCAG 2.2 AA: 2.4.3 Ordem do foco e semântica de diálogo modal. | Alta para pessoas que navegam por teclado; a cada consulta de detalhe nesses módulos. | Reutilizar portal e hook de foco, mover o foco ao título/primeiro controle, conter Tab, restaurar foco ao acionador e garantir fundo inerte. Esforço baixo/médio. | Confirmado por código; requer validação com teclado e leitor de tela. |
| UX-05 — Textos pequenos de Logs não atingem contraste WCAG AA | Administração → Logs e auditoria. app/globals.css:4008, regras logs-table-wrap e logs-detail-body. | Cabeçalhos de 10 px usam #748393 sobre #f8fafb, medido em 3,71:1. Rótulos de 9 px usam #85919d sobre branco, medidos em 3,21:1. O texto de 11 px #8793a0 sobre branco fica em 3,13:1. A regra WCAG 1.4.3 pede 4,5:1 para texto normal. | Cabeçalhos e metadados de investigação ficam mais difíceis de ler, em especial com baixa visão, brilho ou zoom. | Alta no critério AA; recorrente para quem lê Logs. | Escurecer texto ou ajustar fundo até atingir no mínimo 4,5:1; conservar tamanho legível e reforçar hierarquia sem depender só de cor. Esforço baixo. | Relações de cor e contraste confirmados por cálculo de luminância relativo sobre os fundos declarados no CSS; revisar os demais estados depois da alteração. |
| UX-06 — Telas operacionais não têm endereço próprio nem histórico de navegação | Navegação do workspace. app/page.tsx:119, 569, 800–839 e 1147–1175; rotas em app/*/page.tsx. | Página e módulo mudam em estado React, sem URL, history ou popstate. O breadcrumb são spans. changePage também redefine busca e filtros. | Recarregar, compartilhar uma tela, voltar à lista anterior ou retomar uma busca exige refazer passos. Nielsen: controle e liberdade do usuário, reconhecimento em vez de memorização. | Média; cada troca de página; maior para investigações e operação recorrente. | Adicionar URL para destinos principais e parâmetros de filtro selecionados; suportar Voltar/Avançar e retornar à lista preservando contexto. Esforço médio/alto. | Confirmado por código. Definir rotas permitidas por permissão, compatibilidade com refresh e comportamento de drawers antes de implementar. |
| UX-07 — Filtros são descartados a cada navegação | Listas de recebíveis/despesas e navegação do workspace. app/page.tsx:800–811. | changePage zera busca, carteira, status e categoria ao navegar. Não há armazenamento por página. | O usuário que abre um registro relacionado e retorna à lista perde o recorte e repete a busca. Nielsen: eficiência e flexibilidade de uso. | Média/alta em uso diário de listas. | Preservar filtros por página ou codificá-los na URL; incluir “Limpar filtros” para remover de forma explícita. Esforço médio. | Confirmado por código. Evitar que filtros de um módulo se apliquem a outro ou revelem dados não autorizados. |
| UX-08 — Tabelas administrativas mantêm largura maior que telas móveis | Logs, Migrações e matriz de permissões. app/globals.css:798–799 e 4008; componentes de logs/migrations. | A tabela genérica tem min-width:1000px; Logs fixa min-width:900px; as tabelas usam overflow horizontal. Essa visualização não oferece alternativa de cartões no código dessas telas. | A leitura de colunas e ações em celular exige rolagem lateral e pode separar um botão do registro correspondente. | Média; todos os acessos a essas páginas em celular/tablet estreito. | Em menos de 640 px, usar lista/cartões com os campos essenciais e acesso ao detalhe; se manter tabela, indicar região rolável e manter a coluna de identificação e ações disponíveis. Esforço médio. | Risco confirmado por CSS; impacto visual precisa de captura em 360/390 px com login de QA. |
| UX-09 — Escala de listas sem paginação precisa ser validada | Carteiras, Imóveis, Unidades, Locatários, Contratos, Cobranças, Despesas e Obras. app/page.tsx:667–713 e renderizações de listas por map. | A carga inicial obtém listas completas e várias telas percorrem as coleções locais. Paginação explícita aparece em Logs; outras listas mostram contagem e alguns filtros/ordenação. Não há evidência de volume real das instalações. | Com centenas de registros, a rolagem, busca local e tamanho do DOM podem dificultar encontrar registros e aumentar o tempo de carregamento. | Hipótese; frequência depende da base real. | Validar listas com 200 e 1.000 registros; se necessário, paginar/virtualizar mantendo filtros e total visíveis. Esforço médio/alto. | Hipótese, não falha medida. Requer distribuição real de volumes, teste de desempenho e decisão de paginação no serviço existente. |
| UX-10 — Documentação funcional aponta runtime anterior | Planejamento e manutenção. README.md:3; package.json; MAPEAMENTO-FUNCIONAL-E-DADOS-MOCKADOS.md:8, 1511 e 1661–1686. | O README e package.json descrevem React/Vinext com API Hono; o mapa funcional classifica app/ como implementação React inativa e descreve Angular como runtime oficial. | Quem implementa ou homologa pode escolher a tela, serviço ou estado errado e reproduzir fluxos que não pertencem ao produto atual. | Média; a cada manutenção, auditoria ou onboarding técnico. | Atualizar o mapa para a árvore executável atual e marcar explicitamente documentos históricos/obsoletos. Esforço baixo. | Divergência documental confirmada; alinhar responsável técnico e data de validade antes de arquivar conteúdo. |
| UX-11 — Rotas chamadas de protótipo estão no build de páginas | /prototipo-email e /prototipos-notificacoes. app/prototipo-email/page.tsx; app/prototipos-notificacoes/page.tsx. | São rotas visíveis na árvore do app, fora do menu principal; os títulos as apresentam como protótipo/prévia. Não foi confirmado se produção as publica nem se a equipe quer mantê-las. | Um usuário pode abrir conteúdo de exploração fora do fluxo normal e interpretar uma variação como tela oficial. | Baixa/média, condicional à publicação e descoberta da URL. | Confirmar intenção; se forem somente internas, limitar o acesso ou publicação conforme o fluxo de release, sem apagar protótipos úteis ao processo de design. Esforço baixo/médio. | Hipótese a validar com responsável de produto/deploy; nenhuma remoção recomendada sem essa decisão. |

### Síntese Antes / Depois / Por quê

| Antes | Depois recomendado | Por quê |
|---|---|---|
| Menu de Rateios condicionado a despesas:ler e API condicionada a rateios:ler. | Mesmo grant de leitura no catálogo, módulo, página e API; grant de gestão separado. | A página só aparece para quem pode usá-la. |
| Reconexão muda o estado para pronto sem recarregar dados. | Reconexão dispara nova consulta; erro, carregamento e vazio continuam distintos. | Impede que a indisponibilidade se pareça com uma carteira vazia. |
| Uma falha na carga de múltiplos domínios troca o workspace inteiro para erro. | Estado de disponibilidade independente por domínio/tela. | Mantém tarefas sem relação com o endpoint que falhou. |
| Drawer de Logs/Migrações declara modal sem foco restrito. | Mesmo gerenciamento de foco usado pelos diálogos compartilhados. | Mantém teclado e leitor de tela dentro do conteúdo aberto. |
| Texto normal de Logs entre 3,13:1 e 3,71:1. | Pelo menos 4,5:1 em texto normal, com hierarquia e tamanho adequados. | Atende WCAG AA e melhora leitura operacional. |
| Página interna só em estado; filtro é zerado ao navegar. | URL/histórico e filtros retomáveis para telas selecionadas. | Evita repetir busca e permite retomar consulta. |
| Tabela administrativa larga é a principal leitura em celular. | Lista compacta acessível ou tabela com navegação lateral claramente indicada. | Mantém identidade do registro e ação utilizável no viewport estreito. |
| Documento de mapeamento descreve runtime Angular/inativo. | Mapa aderente ao React/Vinext e API que executam atualmente. | Evita análise e implementação no caminho errado. |

## 9. Oportunidades de melhoria

### Quick wins

1. Alinhar a regra de leitura de Rateios ao catálogo e ao middleware do servidor, mantendo rateios:gerir nas ações de alteração.
2. Ao receber evento online, iniciar nova carga e manter a mensagem/skeleton até haver resposta.
3. Usar o gerenciamento de foco já presente em app/confirm-dialog.tsx nos detalhes de Logs e Migrações.
4. Corrigir combinações de texto/fundo de Logs para contraste mínimo de 4,5:1.
5. Atualizar o mapa funcional que descreve o runtime anterior.

### Navegação e arquitetura da informação

- Dar URL às áreas de uso frequente, preservando links profundos por obra, contrato, cobrança e competência de Rateios, sob a verificação de permissões do servidor.
- Tornar o breadcrumb navegável ou renomeá-lo como contexto se não for oferecer retorno.
- Definir o destino de retorno de drawers e forms antes de trocar o estado de página.
- Manter documentos e configurações globais, hoje destacados em grupos próprios do sidebar.

### Operação, filtros e listas

- Manter busca e filtros ao abrir/fechar detalhes e ao retornar para o resultado de origem.
- Validar desempenho com a distribuição real de registros; definir paginação ou virtualização somente após medir.
- Para tabelas de Logs/Migrações em celular, preservar identificação, situação e ação principal sem exigir navegação horizontal constante.
- Não adicionar ações em lote sem observar uma tarefa que se repete e estimar volume/risco de seleção incorreta.

### Formulários e feedback

- Manter assistentes e validação local já existentes; verificar que erros do servidor se associam ao campo correto e não apagam rascunho.
- Na carga de dados, identificar qual módulo está indisponível, o momento da última consulta e a ação de tentar novamente.
- Testar teclado em diálogos, selects e sidebars e conferir que o foco volta ao acionador.

### Acessibilidade e responsividade

- Auditar contraste de todo texto normal, estados e bordas de controles, não apenas os exemplos de Logs.
- Conferir zoom 200%, teclado completo, foco visível, rótulos, texto de erro e fluxo com leitor de tela nos formulários e overlays.
- Capturar cada tela autenticada em 360, 390, 768 e 1440 px; percorrer os estados carregando, vazio, erro, sucesso e permissão negada.
- Revalidar o comportamento com nomes longos, rótulos extensos, valores zero/grandes e listas vazias/longas.

### Estruturais

- Evitar reescrever app/page.tsx ou app/globals.css como primeiro passo. Separar serviços por domínio e estados de carregamento por área em mudanças graduais.
- Manter um inventário de rotas, permissões e componentes e revisar o mapa funcional junto das entregas de módulos.
- Preservar DESIGN.md como fonte de direção visual; corrigir hierarquia e estados localmente antes de rever a identidade.

## 10. Roadmap, critérios e pontos de validação

O roteiro executável, esforço, riscos, validação e critérios verificáveis estão em [ROADMAP-UX.md](ROADMAP-UX.md). A ordem recomendada é P1 (permissão, conexão, isolamento de carga e acessibilidade), depois P2 (navegação persistente, filtros, listas móveis, escala e documentos), sem redesign amplo.

### Critérios transversais de aceite

- A navegação operacional continua respeitando permissões no frontend e no backend; acesso negado não deixa botão que termina em erro inesperado.
- Erro de rede, carregamento, vazio e dado atualizado aparecem como estados diferentes e identificáveis por teclado/leitor de tela.
- Toda ação financeira testada apresenta registro, erro ou confirmação coerente com a resposta do servidor; nenhuma regra de cálculo ou fechamento é alterada pela melhoria visual.
- Diálogos com aria-modal mantêm o foco dentro, fecham com Escape quando permitido e devolvem foco ao acionador.
- Texto normal atinge contraste de pelo menos 4,5:1 e controles continuam utilizáveis com teclado e toque.
- Telas aprovadas são conferidas em 360, 390, 768 e 1440 px, com captura dos estados reais de QA e sem rolagem horizontal da página inteira.
- Uma lista com 200 itens permite identificar total, aplicar/limpar filtro e recuperar o contexto; desempenho precisa ser medido antes de aceitar paginação.
- Fluxos de cadastro, recebimento, pagamento, estorno, apuração e exportação conservam regras e dados existentes.

### Validações humanas pendentes

1. Confirmar se as rotas de protótipo são destinadas a continuar acessíveis em produção.
2. Informar os perfis mais usados no dia a dia e confirmar se leitura de Rateios é independente de leitura de Despesas.
3. Informar volume típico e máximo de carteiras, imóveis, unidades, cobranças, despesas e obras por instalação.
4. Observar operadores iniciantes e avançados localizando um contrato, registrando recebimento, pagando despesa, encontrando uma divergência e exportando relatório.
5. Repetir as jornadas autenticadas no ambiente de QA com captura em desktop e mobile. O registro de homologação de 30/11/2026 pode orientar a preparação, mas não substitui essa validação.
6. Definir se o breadcrumb deve permitir retorno e quais filtros devem ser lembrados após navegação.
