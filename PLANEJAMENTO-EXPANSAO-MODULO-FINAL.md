# Planejamento da Expansão — Módulo Final

**Projeto:** Sistema web de Locações e Obras
**Documento de origem:** Proposta Comercial — Módulo Final: Financeiro, Rateios, Relatórios e Automações (28/10/2026)
**Finalidade:** referência de escopo e dependências para as próximas fases de desenvolvimento
**Status:** planejamento; nenhuma alteração funcional foi implementada neste trabalho.

## 1. Como ler este planejamento

Este documento organiza as entregas previstas na proposta. As funcionalidades e regras descritas na proposta são requisitos de escopo; não são comandos para alterar o sistema agora. A solicitação atual limita o trabalho à análise e documentação.

As páginas abaixo são uma decomposição funcional para planejamento, não uma decisão final de rotas, nomes no menu ou layout. Onde a proposta não define campos, estados, critérios ou comportamento, isso aparece como ponto a validar, em vez de uma regra presumida.

## 2. Visão geral da expansão

A etapa conclui o sistema reunindo no mesmo contrato quatro frentes originalmente restantes — **Financeiro; Rateios e prestação de contas; Relatórios, auditoria e permissões** — e dois recursos adicionais pedidos pelo escritório: **avisos automáticos por WhatsApp** e **conciliação bancária por arquivo**. A proposta explica a unificação porque rateios dependem dos lançamentos financeiros e auditoria/permissões devem cobrir os módulos já entregues desde a construção do Financeiro.

Os dados existentes em **Locações (Módulo 1)** e **Obras e Reparos (Módulo 4)** formam as fontes de caixa e dos relatórios. A proposta afirma que não é necessária migração ou recadastramento para esta etapa.

| Frente | Objetivo | Fase proposta |
|---|---|---|
| Financeiro | Registrar e acompanhar despesas, fornecedores, contas a pagar e pagamentos, e consolidar entradas e saídas em fluxo de caixa realizado e projetado. | 1 |
| Rateios e prestação de contas | Calcular resultado por imóvel e sócio usando recebimentos do período, despesas classificadas e regra de divisão; fechar período e gerar demonstrativos. | 1 |
| Base de auditoria e permissões | Auditar operações nos módulos existentes e novos; substituir acesso administrativo único por usuários, perfis e permissões granulares. | Fundação na Fase 1; relatórios e gestão de acessos completos na Fase 2 |
| Relatórios e exportações | Consultar indicadores operacionais/gerenciais com filtros e exportar relatórios e demonstrativos em PDF e Excel. | 2 |
| Avisos WhatsApp | Enviar avisos programados de vencimento de cobrança, recebimento baixado, vencimento de contrato e vencimento de despesa; manter regras e histórico de entrega. | 2 |
| Conciliação por arquivo | Importar retorno bancário CNAB 240 ou OFX, sugerir identificação de cobranças e baixas em lote após conferência humana. | 2 |

## 3. Base atual do sistema e impacto esperado

### 3.1 Contexto técnico encontrado

O repositório contém front web, API Hono, serviços de domínio e schema SQLite com transações, auditoria, autenticação e permissões. Há implementação de Locações e de Obras, APIs para despesas/fornecedores e financeiro de obra, e páginas de gestão de usuários, permissões e logs. O planejamento deve tratar a nova etapa como expansão e integração dessa base, não como implantação de um sistema sem módulos prévios.

O domínio já modela despesas, pagamentos, fornecedores, categorias, contas financeiras, recebimentos, cobranças, contratos, imóveis, obras, sócios e participações. O caixa da obra existe no contexto de cada obra; a proposta pede **um fluxo consolidado** do escritório, incluindo recebíveis de Locações, pagamentos e projeção por vencimentos já lançados. A existência de uma entidade ou tela não comprova por si só que todos os fluxos de negócio desta proposta estejam entregues.

### 3.2 Funcionalidades existentes a reutilizar/adaptar

- **Locações:** cadastro de imóveis, locatários, contratos, cobranças, recebimentos, baixas e pendências. As cobranças são incluídas por competência como hoje; a proposta mantém esse lançamento manual.
- **Despesas e fornecedores:** já existem estruturas de domínio, API e permissões para despesas, categorias, fornecedores e pagamentos. A etapa deve confirmar a cobertura da UX e adaptar o módulo para registrar competência, categoria, imóvel, relação com obra, vencimentos, pagamentos parciais/totais e visões de contas a pagar previstas.
- **Obras:** financeiro por obra, despesas ligadas a obras, pagamentos, sócios e participações já compõem a base. O Financeiro geral deve consolidar os movimentos existentes sem duplicar lançamentos ou misturar o caixa geral com o caixa específico de obra.
- **Usuários/permissões/auditoria:** já há componentes/telas e infraestrutura para usuários, grants e logs. A proposta requer ampliar/revisar cobertura para os módulos entregues e novos, e oferecer perfis definidos, inclusive restrição de visualização de valores financeiros e demonstrativos. Não se deve presumir que apenas a tela atual satisfaça esse escopo.
- **Relatórios:** há utilitários de relatório contábil no código. A proposta amplia o escopo para relatórios operacionais/gerenciais e formatos PDF e Excel; deve-se validar o que é reutilizável.

### 3.3 Ressalva sobre documentos preexistentes

Há documentação de mapeamento mais antiga no repositório que descreve uma versão Angular baseada em mocks, enquanto os módulos e serviços atuais do código e documentos posteriores registram uma evolução com API, banco e autenticação. Antes da implementação, validar a branch/versão publicada que será a base do trabalho. Este plano considera as estruturas atuais de frontend/API/banco e os registros de integração posteriores, sem tratar um documento histórico de mapeamento como estado atual definitivo.

## 4. Estrutura dos módulos e páginas

### Módulo A — Financeiro geral

**Responsabilidade:** controlar obrigações e saídas operacionais e apresentar caixa consolidado. Deve consumir recebimentos do Módulo 1 e pagamentos do próprio Financeiro, incluindo projeção derivada de vencimentos já lançados.

#### A1. Visão geral / Fluxo de caixa

**Tipo:** página nova ou adaptação do painel financeiro existente.
**Funções previstas:**

- Consolidar entradas e saídas por período e apresentar saldo acumulado.
- Considerar como entradas os recebimentos já registrados no Módulo 1.
- Considerar como saídas os pagamentos registrados neste módulo.
- Apresentar projeção baseada nos vencimentos futuros já lançados.
- Oferecer a leitura unificada de caixa que hoje não existe.

**Interações:** acessar a visão financeira; escolher período (o relatório menciona filtro por período, mas o conjunto de filtros desta tela não está detalhado); navegar para o lançamento ou obrigação correspondente, se houver vínculo disponível. A navegação direta é uma proposta de UX, validar.

**Não inferir:** fórmula de saldo inicial, regime de caixa/competência da projeção, status que entra em cada total, agrupamentos/gráficos, conta bancária como dimensão ou tratamento de estornos nesta visão. Definir em validação funcional.

#### A2. Despesas

**Tipo:** adaptar a página de Despesas já existente.
**Funções previstas:**

- Registrar despesas por competência, categoria e imóvel.
- Vincular despesa a obra/reparo existente quando aplicável.
- Classificar cada despesa como **comum** ou **específica de um imóvel**, classificação usada também no rateio.
- Acompanhar obrigações com vencimento e estado aberto, vencido ou pago.
- Permitir filtros por fornecedor, imóvel e período na visão de contas a pagar.
- Manter lançamento manual de despesas como operação do escritório.

**Operações:** criar/registrar despesa; consultar obrigações; classificar como comum/específica. Edição, exclusão, cancelamento, anexos e demais campos não ficam definidos na proposta; preservar regras existentes e validar cobertura.

#### A3. Fornecedores

**Tipo:** adaptar cadastro/consulta existentes.
**Funções previstas:** cadastrar dados de contato, associar fornecedores às despesas lançadas e consultar histórico de pagamentos realizados.

**Operações:** cadastrar e consultar fornecedor; navegar entre fornecedor, despesas e pagamentos relacionados. Edição/inativação e campos exatos do contato devem seguir o comportamento atual do sistema ou ser validados, pois não foram detalhados na proposta.

#### A4. Contas a pagar

**Tipo:** nova visão/fila sobre as despesas e pagamentos existentes, ou adaptação da listagem de despesas.
**Funções previstas:** acompanhar vencimentos e status; identificar valores em aberto, vencidos e pagos; filtrar por fornecedor, imóvel e período.

**Dependências:** despesas, fornecedores, imóveis e pagamentos. Não é uma nova obrigação financeira desvinculada do cadastro de despesas; evitar duplicidade de entidades ou valores.

#### A5. Pagamentos

**Tipo:** adaptar fluxo de baixa/pagamento de despesa já disponível no domínio.
**Funções previstas:** registrar pagamentos totais ou parciais, com data, valor, forma de pagamento e observação; manter histórico de cada conta.

**Pontos que a proposta não resolve:** múltiplos pagamentos e valores parciais estão previstos, mas a semântica de saldo, estorno, pagamentos duplicados, alteração de baixa e forma de pagamento aceita precisa respeitar modelo atual e ser validada. Não presumir integração de saída com o banco.

### Módulo B — Rateios e prestação de contas

**Responsabilidade:** calcular resultado por imóvel e sócio a partir de receitas, despesas classificadas e participação aplicável; produzir demonstrativos e congelar períodos já prestados.

#### B1. Configuração de regras de rateio

**Tipo:** página nova de configuração (ou seção de cadastro de sócios/participações).
**Funções previstas:**

- Definir percentuais de divisão por sócio.
- Permitir regra específica por imóvel quando a participação não for uniforme.
- Registrar as regras e exceções entregues pelo escritório no início da Fase 1.

**Validações previstas:** respeitar percentuais definidos por sócio e as exceções por imóvel. A proposta não define se percentuais devem somar 100%, se regra é temporal, como tratar mudança de participação no meio do período ou casas decimais/arredondamento. Resolver antes da implementação. Reutilizar cadastro e participações de sócios existentes quando cobrir o caso, sem duplicar cadastro.

#### B2. Apuração por período / rateios

**Tipo:** página nova.
**Funções previstas:**

- Calcular resultado por imóvel e por sócio para um período.
- Considerar recebimentos do período, despesas classificadas (comuns ou específicas) e regra de divisão aplicável.
- Aplicar regra específica por imóvel quando configurada.
- Eliminar apuração recorrente em planilha.

**Fluxo proposto:** selecionar período e consultar a apuração calculada; conferir a abertura de receitas, despesas e rateios; gerar demonstrativo de prestação de contas; fechar o período depois da conferência/prestação. A proposta exige cálculo automático e fechamento, mas não descreve transições, permissões específicas, tratamento de exceções ou reabertura.

#### B3. Demonstrativo / prestação de contas

**Tipo:** página de geração e consulta do demonstrativo; pode integrar a apuração.
**Conteúdo requerido:** período e sócio; abertura de receitas; despesas; rateio aplicado; valor líquido. Gerar por período e por sócio, pronto para envio. A exportação PDF e Excel pertence ao escopo geral de exportações, com formato final a validar.

**Interações:** gerar/consultar demonstrativo, revisar seus componentes e encaminhar para envio. O canal de envio do demonstrativo não é especificado; não confundir com notificações WhatsApp de cobrança/contrato/despesa.

#### B4. Fechamento do período

**Tipo:** ação/estado dentro da apuração e da prestação de contas.
**Regra explícita:** após apurado e prestado, o período fica travado, impedindo alterações retroativas nos lançamentos e preservando a integridade do que foi informado aos sócios.

**Pontos para validação:** quem pode fechar; quando exatamente o período se considera prestado; se existe reabertura excepcional, por quem e com qual registro; se correção ocorre no período subsequente ou por lançamento compensatório. A proposta não concede autorização para editar silenciosamente períodos fechados.

### Módulo C — Relatórios, auditoria, usuários e permissões

**Responsabilidade:** fornecer visão gerencial transversal e controlar/auditar operações em todos os módulos entregues e novos.

#### C1. Catálogo de relatórios e consolidações

**Tipo:** página nova ou ampliação da área de relatórios existente.
**Relatórios previstos:** operacionais e gerenciais sobre locações, recebíveis, obras, despesas e resultado por imóvel.

**Filtros declarados na proposta:** período, imóvel, locatário, fornecedor e sócio. Relatório e disponibilidade de cada filtro devem ser compatíveis com as dimensões aplicáveis.

**Funções:** selecionar relatório/filtros, consultar resultado e exportar em PDF e Excel. A proposta não enumera títulos dos relatórios, colunas, somas, agrupamentos, regras de competência ou modelos visuais; catálogo e leiautes precisam de validação do escritório.

#### C2. Trilha de auditoria

**Tipo:** ampliar consulta de auditoria existente e cobertura transversal.
**Escopo:** cada criação, alteração ou exclusão nos módulos já entregues e nos módulos desta etapa deve registrar quem realizou, data, hora e valor anterior. O texto exige trilha de auditoria em todos os módulos.

**Consulta:** a proposta não lista campos de pesquisa, retenção, exportação ou perfis que podem visualizar o log. Integrar com a infraestrutura append-only/logs já existente e conferir eventos e payloads cobertos antes de abrir o escopo de UI.

#### C3. Gestão de usuários, perfis e permissões

**Tipo:** adaptar telas existentes de usuários/permissões e estender catálogo e enforcement.
**Funções previstas:**

- Cadastrar usuários com perfis definidos, substituindo o acesso administrativo único que a proposta atribui à configuração do Módulo 1.
- Controlar acesso por módulo e por ação.
- Permitir restringir visualização de valores financeiros e demonstrativos para determinados perfis.
- Garantir auditoria e permissões em Locações e Obras, além dos módulos novos.

**Regras:** permissão precisa valer para leitura e ações, inclusive proteção de dados financeiros. A proposta não nomeia perfis nem matriz de ação por perfil. Defini-los com o escritório; não criar perfis presumidos. Aplicar controle no backend e na interface conforme arquitetura atual.

### Módulo D — Avisos automáticos por WhatsApp

**Responsabilidade:** enviar avisos com base em datas/status já registrados, guardar réguas e histórico dos envios. Integração por API oficial **WhatsApp Cloud API da Meta**.

#### D1. Réguas e configurações de avisos

**Tipo:** página nova de configuração.
**Funções previstas:** configurar antecedência/prazo por tipo de aviso e consultar status de entrega por cobrança e por locatário.

**Tipos de aviso:**

1. Lembrete ao locatário antes do vencimento de aluguel ou encargo, com antecedência configurável.
2. Confirmação ao locatário quando o pagamento for baixado no sistema, encerrando a cobrança.
3. Aviso interno e ao locatário antes do vencimento do contrato, com antecedência configurável, para tratar renovação ou encerramento.
4. Aviso interno à equipe antes do vencimento de despesas.

#### D2. Histórico de envios

**Tipo:** seção/página nova de consulta.
**Funções previstas:** registrar envios e permitir consultar status de entrega por cobrança e locatário. O histórico deve ainda identificar o tipo de aviso e o objeto associado para permitir operação; campos detalhados, reenvio e política de falha não foram especificados e precisam de validação.

#### D3. Consentimento e comunicação

**Requisitos explícitos da proposta:** número de telefone dedicado para o sistema (não pode ser o mesmo número já usado no WhatsApp Business sem configuração adicional); conta Meta Business verificada em nome do escritório; consentimento dos locatários; registrar consentimento e permitir descadastramento. O escritório é controlador dos dados pessoais nos termos da LGPD.

**Dependências externas:** API oficial Meta, modelos de mensagem aprovados antes de produção, número dedicado, conta verificada, hospedagem e certificado digital quando aplicável; custos de terceiros repassados pelo custo. Aprovação Meta e acessos bancários/terceiros seguem calendário externo ao prazo de desenvolvimento.

**Fora da proposta:** nenhuma automação por outros canais está contratada. Não assumir envio imediato/tempo real sem definir agendamento, fila e política de tentativas.

### Módulo E — Conciliação bancária por arquivo

**Responsabilidade:** identificar recebimentos de cobranças a partir de arquivo de retorno bancário, permitindo baixa em lote somente após conferência humana.

#### E1. Levantamento técnico bancário

**Tipo:** atividade de descoberta, prevista na primeira semana após aprovação; não é necessariamente página de produto.
**Verificar:** banco usado pelo escritório, convênio de cobrança existente, como locatários pagam atualmente, formato disponível e recursos no portal do banco. A proposta pede retorno bancário e menciona CNAB 240 e OFX.

#### E2. Importação e conferência de retorno

**Tipo:** página/fluxo novo de importação, revisão e confirmação.
**Funções previstas:**

- Importar arquivo de retorno do banco em CNAB 240 ou OFX.
- Identificar automaticamente cobranças correspondentes.
- Apresentar divergências para conferência.
- Permitir confirmação humana das baixas sugeridas em lote.
- Manter divergências sem aplicação automática até confirmação.

**Regra central:** divergências nunca são aplicadas automaticamente. O arquivo é disponibilizado pelo banco (normalmente uma vez ao dia); conciliação por arquivo não é tempo real. A proposta não descreve tratamento para arquivo inválido/duplicado, estornos bancários, liquidação parcial, tarifa, pagamento sem correspondência, conflito de múltiplos candidatos, armazenamento ou reimportação; validar antes de implementação.

**Limite:** leitura de arquivo de retorno do próprio banco. Não usar acesso via agregador Open Finance, declarado inviável por custo. Emissão de boletos e integração bancária para emissão são evoluções futuras orçadas à parte; PIX iniciado pelo sistema não está previsto.

## 5. Fluxos de navegação e operação

### 5.1 Registrar uma despesa e acompanhá-la

1. Usuário autorizado acessa Financeiro > Despesas e lança a obrigação por competência, categoria e imóvel, associando a obra existente se aplicável.
2. Classifica a despesa como comum ou específica de um imóvel.
3. A obrigação passa a aparecer em Contas a pagar com fornecedor, imóvel, período, vencimento e estado correspondente.
4. Ao pagar, registra um ou mais pagamentos totais/parciais com data, valor, forma e observação, preservando o histórico da conta.
5. A saída realizada alimenta o fluxo de caixa; vencimentos futuros alimentam a projeção. Despesa classificada integra o rateio conforme regras configuradas.

### 5.2 Apurar, prestar contas e fechar

1. Usuário autorizado abre Rateios e seleciona o período.
2. Sistema consolida recebimentos do período, despesas marcadas comum/específica e regra por sócio/imóvel.
3. Usuário confere receitas, despesas, divisão e valor líquido por sócio.
4. Gera demonstrativo por período e sócio para envio.
5. Depois de prestado, fecha o período; lançamentos retroativos ficam bloqueados conforme proposta.

### 5.3 Consultar e exportar relatório

1. Usuário com acesso seleciona relatório de locações, recebíveis, obras, despesas ou resultado por imóvel.
2. Informa filtros aplicáveis: período, imóvel, locatário, fornecedor e/ou sócio.
3. Consulta consolidação e exporta PDF ou Excel.
4. Visibilidade de valores respeita a permissão granular do perfil.

### 5.4 Disparo de aviso

1. Regras de antecedência são configuradas para os tipos de evento previstos.
2. Sistema usa vencimentos e baixas já registrados para compor a comunicação apropriada.
3. Avisos a locatário são enviados apenas sob condições de consentimento e após disponibilização dos modelos aprovados pela Meta.
4. Registra envio e estado de entrega para consulta por cobrança/locatário. O escritório pode descadastrar o locatário; o procedimento de tratamento de mensagens pendentes após descadastro deve ser definido.

### 5.5 Conciliação de recebimentos

1. Operador obtém o retorno bancário disponível no portal e importa CNAB 240 ou OFX.
2. Sistema identifica correspondências prováveis com cobranças e lista resultados e divergências para revisão.
3. Operador confere as sugestões e divergências.
4. Somente depois de confirmação do operador o sistema baixa cobranças selecionadas em lote; divergências não são baixadas automaticamente.
5. O recebimento/baixa passa a refletir nas consultas de recebíveis, caixa e relatórios. Detalhes da transação de confirmação e reversão devem alinhar-se às regras existentes de recebimento/estorno.

## 6. Regras de negócio consolidadas

| Área | Regra prevista | Observação de implementação/validação |
|---|---|---|
| Lançamento de receitas | Inclusão manual de cobranças por competência permanece como hoje. | Geração recorrente automática por contrato está fora do escopo. |
| Saídas | Lançamento de despesas, contas a pagar, fornecedores e pagamentos permanece manual. | Integração que inicie pagamento pelo sistema não prevista. |
| Caixa | Entradas vêm de recebimentos lançados em Locações; saídas, dos pagamentos lançados no Financeiro; projeção usa vencimentos futuros já lançados. | Definir fórmula, recorte temporal e saldo inicial. |
| Despesa | Possui competência, categoria e imóvel; pode se vincular a obra/reparo. | Campos/regra para despesa sem imóvel ou ligada a várias obras não especificados. |
| Classificação | Toda despesa do rateio é marcada como comum ou específica de imóvel. | Tornar classificação exigida em que casos e comportamento histórico requer validação. |
| Rateio | Calculado por período e por imóvel/sócio; usa recebimentos, despesas classificadas e percentuais aplicáveis; pode haver regra específica por imóvel. | Somatório, exceções, vigência, arredondamento e despesa comum não detalhados. |
| Fechamento | Período apurado e prestado fica travado para impedir alteração retroativa. | Política de reabertura/correção e ator autorizado pendentes. |
| Relatórios | Cobre locações, recebíveis, obras, despesas e resultado por imóvel. | PDF e Excel; catálogo, fórmula e leiautes pendentes. |
| Auditoria | Registrar autor, data, hora e valor anterior de criação, alteração ou exclusão em todos os módulos. | Confirmar se manter valor posterior e demais metadados do mecanismo atual; texto da proposta só enumera os campos acima. |
| Permissões | Por módulo e ação; certos perfis podem ter restringida a visualização de valores financeiros/demonstrativos. | Perfis e matriz não informados. |
| Avisos | Automatizar quatro tipos listados usando datas/status existentes. | Antecedências configuráveis; momento de processamento, tentativas e janela de envio pendentes. |
| Consentimento | Registrar consentimento WhatsApp e permitir descadastro; escritório é controlador. | Captura, prova, revogação e retenção devem ter validação operacional/jurídica. |
| Conciliação | Arquivos CNAB 240/OFX; identificar cobranças; divergências sempre revisadas; baixa em lote confirmada manualmente. | Não é em tempo real. |
| Open Finance | Não usar agregador; custo considerado inviável. | Fora do escopo contratado. |
| Emissão/PIX/contabilidade | Emissão de boletos/API bancária futura e orçamento à parte; PIX iniciado pelo sistema não previsto; integração contábil/fiscal e emissão de nota não previstas. | Não adicionar ao planejamento como entrega corrente. |

## 7. Integrações e dependências

| Entrega | Depende de |
|---|---|
| Fluxo de caixa consolidado | Recebimentos e baixas existentes em Locações; despesas e pagamentos; vencimentos de contas/despesas; critérios acordados para caixa e projeção. |
| Contas a pagar | Despesas, fornecedores, imóveis, categorias e registros de pagamento. |
| Classificação de despesa por rateio | Cadastro de despesa integrado a imóvel e classificação comum/específica; vínculo a obra quando aplicável. |
| Regras de rateio | Cadastro de sócios/participações e exceções por imóvel; definição de percentuais antes do início da Fase 1. |
| Apuração e demonstrativo | Fluxo financeiro íntegro; recebimentos e despesas do período; regra de rateio definida e aprovada. |
| Fechamento | Resultado apurado/prestado; decisão sobre autorização e correções excepcionais. |
| Relatórios | Dados persistidos de Locações, Obras, Financeiro e rateios; permissões por campo/ação; definições de indicador e leiaute. |
| Auditoria transversal | Fundação existente de auditoria + eventos de todos os endpoints/ações existentes e novos; validação de cobertura por módulo. |
| Permissões | Usuários/perfis/grants existentes; catálogo ampliado e validação backend/frontend para novas ações e valores financeiros. |
| Avisos de cobrança/recebimento | Locatário, contato/telefone, cobrança, vencimento, registro de baixa e consentimento. |
| Avisos de contrato | Contrato, locatário/telefone, datas de vencimento e antecedência acordada. |
| Avisos de despesa | Despesa/vencimento e destinatários internos definidos pelo escritório. |
| WhatsApp | Número dedicado, Meta Business verificada, API oficial, modelos aprovados, consentimento e custos/infraestrutura de terceiros. |
| Conciliação | Banco/convênio e formatos efetivamente disponibilizados; levantamento no portal; cobranças de Locações e processo de baixa existente; operador para conferência. |
| PDF/Excel | Catálogo e leiautes definidos; agregações corretas; respeito a permissões e escopo do usuário. |

## 8. Organização do desenvolvimento em etapas

A proposta prevê duas fases contratuais, cada uma terminando em entrega validada pelo escritório, dentro de 20 a 24 semanas após aprovação. A sequência abaixo organiza dependências dentro desses marcos sem criar promessa de prazo por página.

### Fase 1 — semanas 1 a 12: Financeiro, rateios e fundação

**Etapa 1. Descoberta bancária e regras (início da Fase 1)**

- Levantamento do banco, convênio, meios atuais de pagamento e formato de retorno disponível.
- Definição das regras/percentuais por sócio e exceções por imóvel, entregues pelo escritório no início da Fase 1.
- Resolver fórmulas de caixa, competência, despesas comuns, arredondamento, período e fechamento antes do cálculo.
- Validar telas principais e dados de entrada, evitando supor regra contábil ausente da proposta.

**Etapa 2. Fundação transversal necessária**

- Revisar cobertura de auditoria, catálogo de permissões e capacidade de restringir valores/demonstrativos.
- Instrumentar ações do Financeiro e alterações necessárias em Locações e Obras desde as primeiras entregas.
- Preservar autenticação, regras de escrita/auditoria, representação monetária e APIs existentes; decidir extensão do modelo somente após mapeamento de entidades atuais.

**Etapa 3. Financeiro e contas a pagar**

- Adaptar despesas, fornecedores e registro de pagamentos; incluir visão de contas a pagar com filtros solicitados.
- Consolidar fluxo de caixa realizado e projetado a partir de recebimentos e vencimentos já registrados.
- Integrar despesas a imóveis e obras sem duplicar movimento financeiro.

**Etapa 4. Regras, apuração e prestação de contas**

- Configurar percentuais e exceções por imóvel.
- Implementar cálculo por período, imóvel e sócio a partir de receitas e despesas classificadas.
- Gerar demonstrativo e fechamento de período com bloqueio retroativo conforme decisão validada.

**Validação e entrega da Fase 1:** escritório valida as telas principais em até cinco dias úteis após apresentação, segundo proposta. Ao fim da fase, deve operar o controle financeiro e emitir prestação de contas sem depender da Fase 2. Entrega publicada em ambiente online, acessos configurados, orientação de uso e 30 dias de correções limitadas às funcionalidades previstas na fase.

### Fase 2 — semanas 13 a 24: relatórios, automações e conciliação

**Etapa 5. Relatórios e exportações**

- Aprovar catálogo, filtros, colunas, fórmulas e modelos PDF/Excel.
- Implementar consultas operacionais/gerenciais em Locações, Recebíveis, Obras, Despesas e Resultado por Imóvel.
- Aplicar restrições financeiras por perfil nos dados apresentados e exportados.

**Etapa 6. Auditoria completa, usuários e permissões**

- Finalizar navegação/consulta da trilha de auditoria e verificar cobertura dos módulos já entregues e dos novos.
- Adaptar gestão de usuários, perfis definidos e grants por módulo/ação; validar restrição de valores e demonstrativos.
- Não ampliar permissões implicitamente para usuários existentes; definir migração/atribuição de perfis antes da ativação.

**Etapa 7. Avisos e resumos internos por e-mail (substitui WhatsApp)**

- Enviar um resumo diário aos usuários internos ativos com permissão para os módulos incluídos; o Master pode definir o endereço de destino da conta administradora. E-mails cadastrados para locatários são bloqueados.
- Permitir configurar horário e fuso, além de selecionar: cobranças que vencem em até sete dias, cobranças vencidas, novas cobranças em aberto, recebimentos/estornos do dia anterior, contas a pagar com vencimento em até sete dias ou em atraso e contratos ativos cujo prazo termina em até 30 dias ou já foi ultrapassado em até 30 dias.
- Usar Gmail API/OAuth com credenciais protegidas no servidor e agendamento assíncrono. Gerar HTML e texto, com dados completos e link de acesso à plataforma.
- Registrar endereço, estado, identificador do Gmail, tentativas e erro resumido. Evitar duplicidade por usuário/data e permitir até duas novas tentativas após falha, com intervalo de dez minutos.
- Enviar somente quando houver conteúdo relevante e nunca enviar avisos a locatários. Validar destinatários, conteúdo, permissões, fuso e falhas antes da publicação.

**Etapa 8. Conciliação por arquivo**

- Implementar importação CNAB 240 e OFX conforme formato confirmado no levantamento.
- Apresentar identificação sugerida e divergências para revisão.
- Confirmar baixas em lote somente sob ação do operador; reconciliar os resultados com cobrança/recebimento e relatórios.

**Validação e entrega da Fase 2:** validação das telas principais em até cinco dias úteis; publicação online, acessos, orientação e 30 dias de correções restritas ao escopo. Conclusão encerra o plano de módulos original da proposta.

### Critérios de dependência entre etapas

- Rateio não inicia cálculo final antes das regras de participação e exceções serem entregues e validadas.
- Fluxo consolidado não conclui até que fontes de recebimentos, pagamentos e vencimentos e o significado de realizado/projetado sejam acordados.
- Relatórios precisam de definições de indicadores e matriz de acesso antes de declarar totais e exportações corretos.
- Avisos externos dependem de credenciais, número, aprovação de conta/modelos e consentimento; o prazo de terceiros não é prazo de desenvolvimento.
- Conciliação depende do levantamento e de um arquivo/formato real aprovado para teste; escopo CNAB/OFX deve corresponder ao que o banco de fato libera.
- Cada fase possui validação do escritório ao término. A proposta dá até cinco dias úteis para validar telas principais; combinar como tratar apontamentos fora desses cinco dias sem presumir aceitação tácita.

## 9. Itens explicitamente fora do escopo

- Emissão de boletos e integração via API bancária para emiti-los: evolução futura, orçamento à parte.
- Geração automática recorrente de cobranças por contrato: evolução futura, orçamento à parte.
- Pagamentos ou cobranças PIX iniciados pelo sistema.
- Integração contábil/fiscal, inclusive emissão de notas fiscais.
- Portal do locatário ou aplicativo móvel.
- Migração de histórico anterior ao início do sistema: orçamento à parte se necessária.
- Conciliação via agregador Open Finance: inviabilizada pelo custo; a proposta escolhe leitura do retorno do próprio banco.

A rotina manual continua para lançamento de despesas, contas a pagar/fornecedores, pagamentos realizados, inclusão de cobranças por competência, classificação comum/específica de despesa e conferência/confirmação de divergências bancárias.

## 10. Dúvidas, lacunas e conflitos para validação

### 10.1 Decisões de regra de negócio

1. **Rateio:** percentuais precisam somar 100%? Como alocar despesas comuns entre imóveis/sócios? Quais exceções existem por imóvel? Como lidar com participação vigente em apenas parte do período, troca de sócio, centavos residuais e ajustes posteriores?
2. **Base da receita:** “recebimentos do período” significa data de recebimento, data de crédito ou competência da cobrança? Como tratar recebimento parcial, estorno, acordo/parcelas e valores não identificados?
3. **Base de despesa:** despesa entra por competência, vencimento ou data do pagamento no rateio? Como classificar despesa sem imóvel e despesa de obra já vinculada a imóvel? A saída no caixa usa data do pagamento, conforme definição operacional?
4. **Caixa projetado:** qual saldo inicial, horizonte, agrupamento e tratamento de itens vencidos/renegociados? A previsão inclui cobranças futuras manuais já lançadas e despesas futuras? Qual critério distingue caixa realizado de resultado por competência?
5. **Fechamento:** quais papéis podem fechar? O que caracteriza “prestado”? Existe reabertura controlada? Como corrigir erro sem alterar o que já foi comunicado aos sócios?
6. **Pagamentos parciais:** quais estados devem aparecer na conta a pagar? Como tratar pagamentos múltiplos, saldo residual, estorno e baixa duplicada, alinhando a modelagem atual?

### 10.2 Relatórios, auditoria e acesso

7. Quais relatórios específicos, fórmulas, colunas, agrupamentos, periodicidade e leiautes PDF/Excel são esperados?
8. Quais são os nomes e poderes dos perfis? Que campos financeiros/demonstrativos cada perfil pode ver? A restrição aplica-se também a dashboards, pesquisa, exportação, APIs, logs e notificações?
9. “Valor anterior” na auditoria é suficiente para alteração/exclusão? Qual retenção, filtro, exportação e perfil de consulta são necessários? A infraestrutura atual conserva antes/depois e códigos de evento; confirmar a política visível ao usuário.
10. Como perfis definidos são atribuídos aos usuários atuais que hoje têm acesso administrativo? Quem administra usuários e permissões?

### 10.3 WhatsApp e LGPD

11. Qual a origem/prova do consentimento existente, como será capturado para novos locatários e qual registro é necessário para descadastro?
12. Qual o destinatário interno para vencimento de contrato e despesa, e quais horários/janelas e dias úteis de envio?
13. Qual o intervalo de antecedência por tipo, conteúdo dos modelos, tratamento de erro/reenvio, status e política para dados de contato ausentes?
14. Qual retenção do histórico de mensagens e quais informações podem ser exibidas aos usuários?

### 10.4 Arquivos bancários

15. Qual banco, convênio, meios atuais de pagamento e arquivo efetivamente disponível? Para CNAB 240, quais banco/variante/versão/código de carteira? Para OFX, qual versão e campos de referência?
16. Como deduplicar reimportações? Como tratar divergência de valor, pagamento parcial, tarifa, crédito agregado, chargeback/estorno e ausência de identificador único?
17. A confirmação em lote é toda-or-nothing ou pode confirmar subconjunto? Que resumo/recibo de importação e trilha de auditoria deve ser exibido?

### 10.5 Arquitetura e operação

18. Confirmar qual branch e versão publicada correspondem ao sistema em operação, dada a diferença entre o antigo inventário Angular/mock e a base atual com API e persistência.
19. Confirmar ambiente de hospedagem, estratégia do backend/banco e armazenamento seguro dos arquivos bancários. A proposta requer operação online, mas o desenho de publicação/segredos não está definido neste documento.
20. Definir política de backup, proteção, retenção e remoção dos arquivos de retorno e dos dados de integração Meta, sem presumir upload permanente.
21. Os valores por frente, parcelas, mensalidade e repasse de terceiros pertencem à proposta comercial. Este plano funcional não converte preços em requisitos técnicos.

## 11. Premissas documentadas na proposta

- Cronograma de 20–24 semanas após aprovação, em duas fases de 12 semanas.
- Validação pelo escritório das telas principais em até cinco dias úteis após cada apresentação de fase.
- Entrega online, acessos configurados, orientação de uso e 30 dias para correções relacionadas às funcionalidades previstas em cada fase.
- Atraso em dependências do contratante desloca o cronograma proporcionalmente; aprovação de modelos Meta e liberação bancária seguem o calendário de terceiros.
- Contratante fornece número dedicado, Meta Business verificada, consentimento dos locatários, acesso e informações bancárias, regras de rateio no início da Fase 1 e valida as telas.
- Mensagens, hospedagem e certificado digital, quando aplicável, são custos de terceiros repassados pelo custo.

## 12. Referências internas consultadas

- Proposta Comercial — Módulo Final: Financeiro, Rateios, Relatórios e Automações, datada de 28/10/2026, 7 páginas.
- `INTEGRACAO-MODULOS.md` e `IMPLEMENTACAO-BANCO-DE-DADOS.md`: registro de arquitetura, entidades, integrações e pontos já entregues no repositório.
- `MAPEAMENTO-FUNCIONAL-E-DADOS-MOCKADOS.md`: inventário anterior, usado como referência histórica e comparado com os registros posteriores por conter descrição de arquitetura anterior à base atual.
- Código de navegação do front-end, serviços de domínio, catálogo atual de permissões e schema do banco: verificação complementar do estado atual. Esta verificação não foi uma auditoria de implementação nem validação de produção.
