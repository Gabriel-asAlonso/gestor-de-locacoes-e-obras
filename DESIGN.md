# Locações & Recebíveis — sistema visual

## Notificações por e-mail — Rotina em panorama, opção 05

### E-mail diário — visual aprovado, sempre completo

- Visual aprovado em 27/11/2026: cabeçalho marinho, marca L·R, valores em duas colunas, vencidos em coral e grupos separados por faixa de vencimento. Saldo, vencimento, cliente, imóvel, unidade e identificação aparecem em cada registro; ação azul no fechamento.
- Sempre incluir todos os registros dos assuntos habilitados, sem recorte por quantidade. Isso vale para vencimentos, cobranças novas, recebimentos e estornos, em HTML e texto. A prévia usa o mesmo renderizador com dados ilustrativos e respeita os assuntos selecionados.
- Fonte única em `shared/daily-summary-template.ts`, reutilizada pelo serviço e pelas prévias. Estrutura com tabelas e estilos inline, adaptação móvel e escape dos conteúdos. Envio continua limitado ao usuário interno autorizado.

- Opção 05 aprovada em 27/11/2026. Acesso em Configurações → Notificações por e-mail no sidebar compartilhado, reutilizando `nav-item`, ícone Lucide e estado ativo existentes. Preservar geometria, cores, tipografia e comportamento do sidebar.
- Página branca com título e ações, âncoras locais de entrega/conteúdo e duas faixas amplas. Contexto à esquerda, controles à direita; no celular, as colunas se empilham. Usar o cabeçalho compartilhado do sistema, sem duplicar navegação ilustrativa do protótipo.
- Azul institucional nas ações e foco; marinho na hierarquia; superfície branca e divisores frios. Tokens limitados à página. Prévia ilustrativa em modal com foco contido, Escape e retorno ao gatilho.
- Preferências vinculadas à sessão: horário, fuso e quatro assuntos. Sem assunto ativo, envio pausado. Somente o e-mail do usuário interno pode receber; conteúdo continua sujeito às permissões reais.
- Salvamento pela API com estados de carregamento, erro recuperável e confirmação. Uma reserva por usuário/dia impede e-mails duplicados; agendador consulta o horário local configurado.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Faixas amplas de entrega e conteúdo | Aprovação da opção 05 | Composição da página | Configuração direta e fácil de revisar |
| Link no sidebar existente | Pedido explícito do usuário | Acesso permanente | Preservar a identidade da navegação |
| Prévia em modal, destinatário da sessão | Requisitos funcionais | Conferência antes de salvar | Não confundir simulação com envio real |
| Assuntos e horário por usuário | Requisitos funcionais | Persistência e rotina | Evitar resumos excessivos e respeitar o fuso |

## Relatórios e exportações — Exportação guiada

- Opção 3 aprovada em 16/11/2026 e aplicada ao fluxo de exportação.
- Acesso fixo no grupo Documentos do sidebar, independente do módulo selecionado. Preservar o cabeçalho e a navegação compartilhados do sistema.
- Fluxo: escolher relatório → definir critérios → conferir e exportar. Etapas em faixa marinho `#17334d`, com etapa atual em círculo claro; escolhas em duas colunas no desktop e uma no celular.
- Os seis documentos permanecem identificáveis por nome, descrição e módulo. Relatórios sem permissão ficam indisponíveis. Demonstrativos de Rateios usam somente dados da apuração operacional real; nunca apresentar dados demonstrativos como financeiros.
- Preparação em superfície branca com critérios à esquerda e amostra do documento à direita. No celular, critérios e amostra se empilham. PDF e Excel são opções explícitas; geração com carregamento, erro recuperável e confirmação do arquivo.
- Tokens locais a `.reports-page`: canvas frio, superfície branca, azul institucional `#3157a4` em ação/foco/seleção, textos `#192f46` e `#4c6177`, bordas `#c5d3e2`. Tipografia Segoe UI e ícones Lucide.
- Prévia é amostra de até quatro registros, identificada como tal. Arquivos incluem todas as colunas e registros selecionados, critérios, emissão e notas de leitura. Valores financeiros em centavos inteiros no modelo; Excel recebe números em reais, PDF possui paginação e fonte Noto Sans incorporada.
- Reutilizar permissões e dados dos módulos de origem. Ao gerar, consultar novamente a fonte autorizada. Distinguir saldo atual de recorte histórico, custo comprometido de pagamento e fluxo realizado de projetado. Critérios e notas são parte do documento.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Assistente em três etapas | Opção 3 aprovada | Fluxo da página | Uma decisão principal por etapa |
| Link fixo no sidebar | Pedido explícito do usuário | Descoberta | Não depender do seletor de módulo |
| Marinho na progressão e superfícies frias | Identidade aprovada | Hierarquia | Continuidade com Rateios |
| Critérios específicos e PDF/Excel visíveis | Escopo validado | Preparação do documento | Evitar repetir consultas operacionais |
| Amostra identificada e notas de cálculo | Integridade dos dados | Prévia e arquivos | Não confundir recorte, caixa e saldos históricos |
| Rateios usam apuração real e fechamentos versionados | Fase 4 | Disponibilidade | Preservar dados internos e históricos reais |

## PDFs — Editorial essencial, opção 1

- Opção 1 aprovada e aplicada em 16/11/2026. Substitui as propostas anteriores de PDF.
- A4 retrato, margens de 48 pt, papel branco, marca discreta e título serifado. Um valor principal e dois totais secundários; tabelas abertas com fios horizontais, valores alinhados à direita e nenhum card decorativo.
- Marinho `#17334d` para leitura e identidade; cinza `#586777` para contexto; divisores `#d4dce4`; azul `#3157a4` para saldo destacado; atenção `#963e50` para vencidos. Cor acompanha significado financeiro.
- Gelasio regular nos títulos e no número principal; Noto Sans regular e semibold no corpo. Fontes incorporadas e distribuídas com licenças SIL OFL em `public/fonts`. A serifa pertence aos documentos e à sua prévia, sem substituir a tipografia da aplicação.
- Cinco adaptações: contratos, recebíveis, despesas, obras e fluxo de caixa. Identidade, datas e valores são organizados em colunas compactas, preservando todos os campos, critérios e notas do modelo.
- Cabeçalhos repetidos, paginação, quebra de nomes extensos e total final. Notas completas continuam em outra página quando necessário. Ausências financeiras continuam como “Não informado”.
- Excel, cálculos, permissões e fluxo de preparação permanecem os existentes. A prévia em tela conserva seu caráter de amostra.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Editorial essencial em retrato | Aprovação explícita da opção 1 | Todos os PDFs de relatórios | Aplicar a composição escolhida |
| Serifa, respiro e fios finos | Protótipo aprovado + design-mestre | Hierarquia do documento | Sofisticação com leitura financeira clara |
| Fontes abertas incorporadas | Regra de distribuição | Consistência do arquivo | Preservar acentuação e aparência em outros dispositivos |
| Campos e notas integrais | Regras existentes dos relatórios | Integridade da exportação | Não perder informação para caber no desenho |

## Excel — Editorial essencial, opção 1 sem congelamento

- Aplicado em 16/11/2026 após aprovação do visual mostrado na captura do usuário, com a correção de congelamento.
- Nos cinco relatórios: marca discreta, título Georgia de 22 pt, corpo e valores Arial de 10 pt, síntese em 16 pt, tabela aberta, fios finos e valores à direita. Sem faixas de fundo na tabela ou cards decorativos.
- Marinho `#17334d`, contexto `#586777`, divisores `#d4dce4`, azul `#3157a4` em saldo destacado e coral `#963e50` para situação vencida. As exceções usam formatação condicional.
- Nenhum congelamento ou divisão de painéis: pedido explícito após a linha cinza atravessar a composição. Gridlines ocultas; filtros nativos mantidos no cabeçalho da linha 11. Na impressão, repetir o cabeçalho, ajustar a largura e paginar verticalmente.
- Preservar todas as colunas e linhas do modelo. Datas e valores tipados; moeda em reais. Totais recalculáveis com resultado inicial igual ao modelo. Se houver valor financeiro ausente, o total correspondente deve ser “Não informado”, nunca soma parcial apresentada como completa.
- Síntese ligada aos totais. Fechamento de caixa usa o último saldo acumulado, nunca a soma dos saldos. Os critérios continuam explicando posição atual, vigência, pagamentos e projeções.
- Aba “Critérios e notas” acompanha a identidade e contém emissão, quantidade, filtros e notas integrais. A prévia em tela permanece uma amostra de até quatro registros.
- Implementação em `app/reports-excel.ts`, com o ExcelJS já usado pela aplicação. Sem mudança de permissões, fontes dos dados, regras financeiras ou geração do PDF.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Editorial essencial | Aprovação do visual da opção 1 | Cinco exportações Excel | Continuidade com a identidade aprovada do PDF |
| Sem congelamento | Correção explícita do usuário | Abas do arquivo | Remover os divisores cinza que atravessavam o conteúdo |
| Tabela aberta e síntese compacta | Protótipo aprovado | Leitura e conferência | Contraste por tipografia e espaço |
| Ausência financeira distinta de zero | Modelo e regras existentes | Dados e totais | Evitar saldo parcial apresentado como completo |

## Direção aprovada

**Fluxo de recebíveis.** O produto revela o caminho que transforma ativos imobiliários em movimento financeiro. A identidade combina uma base operacional clara com fotografia arquitetônica, órbitas e pontos de estado que conectam **ativo → contrato → caixa**.

Sensação: precisa, contemporânea e segura. Não é ornamental, futurista ou bancária genérica.

### Visão Geral de Locações — Pulso do caixa

A Visão Geral transforma o fluxo aprovado para o login em uma leitura operacional mais luminosa, colorida e imediata. O número principal é o resultado projetado; ocupação e recebimento funcionam como os dois sinais vitais do portfólio; gráfico, prioridades e imóvel em destaque formam a mesa de decisão.

- Hierarquia: resultado projetado → ocupação e recebimento → fluxo, prioridades e imóvel → indicadores detalhados.
- Superfície: canvas frio e luminoso com profundidade em azul-marinho apenas no resultado principal.
- Cor: ciano identifica fluxo, verde identifica saúde, coral identifica atenção e amarelo marca o nó ativo da órbita.
- Elemento-assinatura: órbitas concêntricas no resultado, conectando o número financeiro aos sinais de saúde.
- Responsividade: no mobile, resultado, medidores e gráfico permanecem acima dos detalhes; nenhuma informação crítica depende de hover.
- Regra funcional: cálculos, estados vazios e destinos de navegação permanecem inalterados.

## Fluxo de caixa — Panorama executivo

- Direção aprovada: Panorama executivo, opção 1 da série BI.
- Manter o cabeçalho compartilhado e o card segmentado: bloco teal profundo para o saldo projetado, seguido de saldo realizado, entradas e saídas.
- O gráfico principal combina saldo acumulado (linha azul) e movimentação (barras teal/coral em eixo próprio). A projeção usa linha tracejada. No mobile, mostrar a linha com escala legível e consultar os valores no detalhe.
- Abaixo: composição das entradas por imóvel, ranking de categorias de saída e resultado dos vencimentos futuros. Os gráficos permitem consultar os registros de origem.
- Teal `#188f91` identifica esta página; verde `#198b76` identifica entrada; coral `#bc6476` identifica saída; azul `#2d6b88` identifica saldo. Os tokens locais `--cf-*` ficam limitados à página.
- Saldos usam centavos inteiros. Recebimentos usam a data do crédito, com fallback para a data do recebimento. Descontos não viram entrada. Estornos e baixas estornadas são excluídos. O cronograma vigente substitui os itens originais na projeção.
- A abertura considera o histórico disponível, sem simular saldo bancário inicial. Vencimentos de hoje ou anteriores não são deslocados para datas inventadas. Despesas de obras permanecem fora deste consolidado.
- A página exige leitura de cobranças e despesas. O botão de atualização consulta as mesmas APIs usadas pelas telas de origem e preserva os filtros locais.

## Primeira tela

- Desktop: split assimétrico 42/58. Acesso à esquerda; fotografia e promessa à direita.
- Mobile: fotografia com promessa em 232 px; formulário abaixo, sem card.
- Promessa: “Todo imóvel tem um fluxo.”
- Ação principal: “Acessar painel”.
- Elemento-assinatura: órbitas finas com três nós de estado sobre a fotografia.

## Território visual

- Azul-marinho estrutura o contexto e aprofunda a fotografia.
- Azul institucional é reservado a ação principal, foco e informação ativa.
- Azul-claro desenha fluxo e destaca a promessa.
- Verde aparece apenas como estado saudável ou sucesso.
- Superfícies frias sustentam leitura operacional; branco puro fica nos controles.

## Tipografia e composição

- Família: `Segoe UI`, com os fallbacks existentes do produto.
- Display: 62–96 px, peso 580, `line-height: .88`, `tracking: -.065em`.
- Título de acesso: 42–68 px no desktop; 31–34 px no mobile.
- Corpo: 14 px / 1.55. Rótulos: 12 px, peso 700.
- Layout sem cartões decorativos. O formulário vive diretamente na superfície.
- Campos têm 52 px e ações têm no mínimo 54 px.

## Contrato de tokens

Os aliases obrigatórios estão em `app/globals.css` e apontam para a semântica já existente:

- Superfície: `--bg`, `--surface`, `--surface-2`, `--border`.
- Texto: `--text`, `--text-muted`, `--text-subtle`.
- Ação: `--accent`, `--accent-hover`, `--accent-ink`, `--link`.
- Estado: `--success`, `--warning`, `--danger`, `--info`.
- Tipo: `--font-display`, `--font-body`, `--font-mono`, `--text-*`, `--tracking-*`.
- Espaço: `--space-*`, `--section-gap`, `--element-gap`, `--card-padding`.
- Forma: `--radius-button`, `--radius-input`, `--radius-card`, `--radius-image`, `--radius-badge`.
- Movimento: `--ease-out`, `--dur-fast`, `--dur-base`, `--dur-slow`.

Regra do acento: azul institucional somente em ação primária, foco e informação ativa. Verde somente em sucesso ou integridade operacional.

## Ledger de decisões

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Fluxo ativo → contrato → caixa | Conceito aprovado | Assinatura da autenticação | Só faz sentido para este produto |
| Split 42/58 | Direção C aprovada | Operação clara + contexto visual amplo | Mantém o formulário imediato e a imagem protagonista |
| `#10141d` | Paleta existente | Profundidade da fotografia | Preserva a identidade atual |
| `#3157a4` | Paleta existente | CTA, foco e estado ativo | Disciplina o acento |
| `#a9cdff` | Paleta existente | Órbitas e ênfase em display | Torna o fluxo visível sem criar uma nova família de cor |
| `#5cc68c` | Conceito + semântica existente | Estado operacional saudável | Verde tem significado, não decoração |
| Formulário sem card | Princípio de acabamento | Conteúdo direto na superfície | Remove a aparência de template SaaS |
| CTA em cápsula | Invenção justificada | Movimento contínuo | Ecoa o percurso das órbitas |
| Fotografia `complexo-aurora.jpg` | Ativo do projeto | Imagem principal | Perspectiva ascendente reforça patrimônio e fluxo |
| Resultado + dois sinais vitais | Direção A aprovada para a Visão Geral | Primeira dobra do painel | Permite entender saúde financeira e patrimonial em segundos |
| Canvas claro com hero profundo | Conceito “Pulso do caixa” | Contraste entre operação e decisão | Mantém consistência com a identidade sem repetir o login |
| Ciano, verde, coral e amarelo | Semântica dos dados | Fluxo, saúde, atenção e nó ativo | A cor informa; não funciona como decoração arbitrária |

## Componentes de autenticação

- Marca compacta `L·R`.
- Status “Operação integrada”.
- Campo padrão, foco, erro e desabilitado.
- Botão primário normal, hover, ativo, carregando e desabilitado.
- Mensagem de erro com instrução acionável.
- Nota de confiança e confirmação de cadastro.

## Movimento

- Entrada da fotografia: 800 ms com `ease-out`, uma vez por carregamento.
- Hover e foco: 150–200 ms.
- Botão ativo: `scale(.97)` em 160 ms.
- Sem `transition: all`.
- `prefers-reduced-motion` remove a entrada e reduz transições.

## Responsividade

- Acima de 900 px: split 42/58 e fotografia fixa na altura da viewport.
- Até 900 px: imagem acima e formulário abaixo.
- Até 520 px: hero de 232 px; cadastro usa hero de 188 px para priorizar os campos.
- Sem rolagem horizontal em 360 px.

## Fotografia futura

Priorizar fachadas em perspectiva ascendente, céu aberto, vidro, concreto e linhas estruturais. Tratar com contraste frio, saturação moderada e pretos profundos. Evitar interiores genéricos de escritório, chaves na mão e apertos de mão.

## Voz

Frases curtas, específicas e operacionais. Preferir “Acesse o fluxo” e “Solicitar acesso” a abstrações como “Transforme seu negócio”.

## Rateios — apuração mensal e demonstrativos internos

- Fase 4, direção atual: a página do Financeiro abre na competência selecionada e apresenta o resumo de caixa realizado, os demonstrativos por sócio e o resultado por imóvel/unidade.
- Manter o cabeçalho compartilhado, a navegação existente e o sidebar sem redesenho. Regras de participação e divisão de despesas são seções secundárias da mesma página.
- Valores financeiros usam superfícies brancas, textos institucionais, azul de ação, verde para recebimentos/resultados positivos e coral/vermelho para despesas ou resultados negativos. Estados e pendências devem ficar visíveis antes do fechamento.
- As unidades e seus valores aparecem como registros financeiros, sem fotografia ou dado decorativo. O resumo distingue recebido, pago, resultado líquido e valor distribuído.
- Selecionar uma competência atualiza os cartões, movimentos, demonstrativos e fechamento correspondente. O histórico identifica cada versão e preserva o snapshot original.
- No celular, o resumo usa duas colunas compactas e o conteúdo se empilha; nomes, competências e valores não podem ser cortados. Imprimir e exportar permanecem ações internas e explícitas.
- A apuração considera caixa efetivamente recebido/pago, centavos inteiros, distribuição pelo maior resto com desempate estável e compensação de saldo negativo no mesmo imóvel/unidade.
- Um demonstrativo de distribuição não equivale a pagamento ao sócio. As operações e os dados dessa página são internos.
- Tokens `--rt-*` ficam limitados à página Rateios e aos seus painéis.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Apuração mensal como abertura | Etapa 4 | Visão padrão de Rateios | Conferir rapidamente o caixa do período |
| Aluguel por unidade no contrato | Decisão do usuário em 30/11/2026 | Fonte de proporção para cobranças futuras | Alocar recebimentos parciais com base explícita |
| Snapshots de fechamento por versão | Regra aprovada | Histórico financeiro | Preservar cada fechamento e sua correção |
| Regras e despesas em seções secundárias | Etapas 3–4 | Configuração interna | Manter apuração e configuração no mesmo espaço |
| Sidebar e cabeçalho compartilhado preservados | Direção aprovada | Navegação | Manter a estrutura existente do produto |
### Obras — operação por pagamentos (JCK, aprovada em 25/11/2026)

- Escopo exclusivo: detalhe da obra. Dashboard, entrada do módulo e seleção de obras preservam a estrutura anterior. Ao abrir uma obra, a aba inicial é Pagamentos. Abas do detalhe: Pagamentos, Fornecedores, Sócios e aportes, Equipe.
- Cabeçalho compacto com nome, situação e imóvel. Cadastro, orçamento e transições de situação ficam em Dados da obra.
- Faixa acumulada de pagamentos, saldo a pagar e caixa registrado. Filtros alteram somente a lista; no celular a faixa inicia recolhida.
- Indicadores reutilizam as classes existentes de Contas a pagar: `payable-summary`, `summary-paid`, `summary-upcoming`, `summary-payable` e `summary-overdue` para caixa negativo. Mesmo fundo suave em degradê, filete superior e valores coloridos; sem preenchimento sólido. Escopo exclusivo da faixa do detalhe; geometria, conteúdo, dados e demais telas preservados.
- Tabela cronológica por vencimento, busca por fornecedor/descrição/NF/RC, situação e mês. Fornecedor, tipo e origem são filtros progressivos. Listas paginadas.
- Ação de pagamento na própria linha. Valores parciais mantêm saldo e histórico; RC, origem e comprovantes pertencem ao pagamento. NF e classificação pertencem à despesa.
- Fornecedores agrupam os mesmos lançamentos, sem duplicar dados. Sócios mostram solicitado/recebido/pendente; o recebimento sempre identifica o aporte e a cota originais.
- Caixa mostra entradas, pagamentos e estornos em ordem cronológica. Custos previstos da equipe não são apresentados como saídas efetivas.
- Painéis laterais mantêm contexto, foco, fechamento por Escape e proteção de alterações. Escritas desabilitam nova confirmação enquanto a requisição está em andamento.
- Tokens globais permanecem. Acento institucional em ações e seleção; marinho local em valores. Sem fotografia ou indicador decorativo no cabeçalho operacional.
- Dados demonstrativos ficam apenas na validação isolada. A planilha orienta a organização; não há importação nem cálculo fiscal automático.

| Decisão | Origem | Papel / regra | Por quê |
|---|---|---|---|
| Pagamentos como entrada | Protótipo aprovado e rotina da planilha | Ação principal | Reduzir etapas da operação diária |
| NF na despesa, RC/origem no pagamento | Histórico de pagamentos parciais e referência do cliente | Integridade | Evitar sobrescrever referências entre parcelas |
| Fornecedores como agrupamento | Protótipo aprovado | Navegação contextual | Conferir totais sem manter cadastros financeiros duplicados |
| Caixa em painel lateral | Protótipo aprovado | Consulta secundária | Preservar o contexto da lista |
| Resumo recolhido em 360 px | Validação móvel | Hierarquia | Priorizar busca e registros na primeira tela |
