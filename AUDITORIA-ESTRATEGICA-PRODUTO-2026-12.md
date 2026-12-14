# Auditoria estratégica de produto, funcionalidades e automações

**Sistema:** Locações & Recebíveis (Módulo 1 — Locações, Módulo 2 — Obras, Módulo Financeiro)
**Data:** 10/12/2026
**Natureza:** diagnóstico (nenhum código, banco ou configuração foi alterado nesta etapa)
**Base de evidências:** leitura do repositório — `server/` (27 grupos de rotas Hono), `db/schema.ts` (49 tabelas), `app/page.tsx` (4.373 linhas) e demais telas, catálogo de permissões, serviço de e-mail, módulo de rateios, relatórios e a documentação de integração (`INTEGRACAO-MODULOS.md`, `HOMOLOGACAO-ETAPA-9-2026-11-30.md`).

> **Como ler os marcadores de confiança**
> - ✅ **Confirmado**: verificado diretamente no código.
> - 👁️ **Observado**: comportamento deduzido do código, mas não validado em navegação visual (o próprio projeto registra que a validação visual E2E ficou pendente — ver Etapa 10/Homologação 9).
> - ❓ **Hipótese**: precisa de validação com o usuário ou em runtime.
> - 💡 **Sugestão**: proposta de melhoria.

---

## 1. Resumo executivo

O produto é um ERP de gestão patrimonial, locação, recebíveis, despesas e obras, com um módulo adicional de **rateio/prestação de contas por sócio**. A engenharia é **madura e conservadora**: backend Hono + Drizzle sobre SQLite, com **transações auditadas**, **triggers de imutabilidade** e **valores sempre derivados no servidor** (saldo, status, caixa), nunca gravados. Isso é um ativo raro — a base de dados é confiável e auditável por construção. ✅

As maiores oportunidades **não** estão em adicionar funcionalidades, e sim em **colher o valor da base de dados que já existe**:

1. **A informação já está no sistema, mas o usuário ainda trabalha manualmente** — a emissão de cobranças é item-a-item no cliente, embora contrato, encargos, multa, juros e periodicidade já estejam persistidos. É a automação de maior impacto e menor risco.
2. **O frontend é um único arquivo de 4.373 linhas** (`app/page.tsx`) — um risco de manutenção e performance que afeta indiretamente a experiência (tempo de carga, regressões).
3. **Dezenas de campos são coletados na interface e descartados** (divergências registradas nos Grupos 4–8): o usuário digita desconto, juros, competência, conta financeira, comprovante, anexos — e nada é salvo. Isso gera retrabalho e perda de confiança.
4. **Faltam ganchos proativos**: o sistema reage a comandos, mas quase não antecipa (o único processo proativo é o e-mail diário). Há espaço grande para alertas contextuais e próximas ações sugeridas.
5. **IA tem um único caso de uso de alto valor e baixo risco**: extração de dados de documentos (contratos, notas, comprovantes) para pré-preencher cadastros. Os demais devem ser automação determinística.

**Top 3 quick wins:** (a) prévia assistida de cobrança a partir do contrato; (b) expor na UI as ações que o backend já suporta mas a tela esconde (estorno de recebimento, pagamento parcial, edição de despesa); (c) persistir os campos já coletados que hoje são descartados.

---

## 2. Visão geral do sistema

### 2.1 Arquitetura (✅ confirmado)

```mermaid
flowchart LR
  subgraph Cliente["Frontend — React 19 / Vinext (Next 16)"]
    P["app/page.tsx (4.373 linhas)\nSPA com sidebar, drawers, wizards"]
    RS["registry.service.ts\n(DTOs, mapeadores, chamadas)"]
    AC["api-client\nBearer em memória + refresh"]
  end
  subgraph API["Backend — Hono + Drizzle (Node)"]
    MOD["registerModules()\n27 grupos de rotas"]
    DB["db/ — transação auditada\nnextCode / withTransaction"]
  end
  SQLITE[("SQLite\n49 tabelas\ntriggers de imutabilidade/auditoria")]
  GMAIL["Gmail API\n(resumo diário)"]
  P --> RS --> AC -->|"/api/*"| MOD --> DB --> SQLITE
  CRON["systemd timer\nlocacoes-email-resumo"] --> EMAIL["send-daily-summary"] --> GMAIL
```

- **Padrões de qualidade confirmados no código:** todo movimento financeiro é imutável (recebimento, pagamento, estorno = lançamento oposto, nunca edição); status/saldo/caixa são **derivados** em `derive.ts`/serviços e nunca persistidos; códigos sequenciais via `nextCode`; validação Zod estrita; permissões efetivas por `/auth/me`.
- **Hospedagem:** VPS HostGator, em produção para a cliente desde 28/10 (ver memória de deploy). A API Node + arquivo SQLite roda no servidor; o build do front é servido pelo mesmo host.
- **Automação existente:** 1 (resumo financeiro diário por Gmail, disparado por `systemd timer`).

### 2.2 Inventário de módulos

| Módulo | Funcionalidades | Objetivo | Fluxo atual | Integrações | Observações |
|---|---|---|---|---|---|
| **Painel (Visão geral)** | Indicadores de recebíveis, unidades, contratos, despesas; atalhos | Dar o pulso do negócio | `DashboardPage` agrega **no cliente** sobre a base completa carregada | Lê cobranças, despesas, contratos, unidades | 👁️ Agrega client-side; correto no volume atual, ponto de escala |
| **Patrimônio** (Carteiras, Imóveis, Unidades) | CRUD, documentos por imóvel, filtros | Estruturar o acervo | Lista → modal/wizard → drawer de detalhe | Carteiras↔Imóveis↔Unidades | ✅ Integrado; sem exclusão física |
| **Locação** (Locatários, Imobiliárias, Contratos) | CRUD, vínculo locatário↔imobiliária, contrato com unidades + composição de encargos | Formalizar a locação | Wizard de 3 etapas (contrato) | Resolve nome→UUID | ✅ Integrado; **edição/encerramento de contrato limitados na UI** |
| **Recebíveis** (Cobranças, Recebimentos, Negociações) | Emissão por competência, recebimento com alocação, acordo com parcelas, estorno | Gerir o fluxo de entrada | Modal de emissão (revisão manual de itens) | Valores derivados no servidor | ✅ Integrado; **estorno e recebimento por parcela não expostos na UI** |
| **Financeiro** (Despesas, Fornecedores, Fluxo de caixa, Rateios) | Despesa + pagamento + reabertura, caixa realizado/projetado, apuração e fechamento por sócio | Gerir saída e distribuição | Lista → modal → drawer; rateios com abas apuração/regras/despesas | Contratação de obra entra como despesa `contratacao_obra` | ✅ Integrado; **sem tela de edição de despesa; pagamento parcial e conta financeira não expostos** |
| **Obras (Módulo 2)** | Obra, atividades/planejamento, equipe, fornecedores/contratações, sócios/aportes, caixa, diário, pendências, painel | Gerir execução e custo de obra | Detalhe com abas; ações geram diário automático | FKs para cadastros globais | 🟡 Grupos 6–8/10 integrados; **Grupo 9 (sócios/aportes) parcialmente mock neste checkout** |
| **Relatórios e exportações** | 6 relatórios (contratos, cobranças, despesas, obras, caixa, resultado por imóvel) com PDF e Excel | Prestação de contas e análise | Seleção de relatório + filtros → export | Reaproveita dados carregados + apuração de rateio | ✅ `reports-model/pdf/excel` |
| **Notificações por e-mail** | Resumo financeiro diário configurável (conteúdo, horário, destinatário) | Alertar proativamente | Preferências na UI + envio agendado | Gmail API; respeita permissões do destinatário | ✅ Único canal proativo |
| **Acessos** (Usuários e permissões) | Hierarquia Master/Gestor/Usuário, matriz de permissões delegáveis, senha provisória | Controle de acesso | Tela de gestão + matriz | `/auth/me` efetivo | ✅ Ver memória de hierarquia |
| **Auditoria e migração** | Logs de auditoria, logs técnicos, pendências de migração com lacunas | Rastreabilidade e importação | Páginas dedicadas | Trilha automática por triggers | ✅ Migração com reconciliação de lacunas |

### 2.3 Perfis de usuário (✅ confirmado no catálogo e na memória)

| Perfil | Papel | Módulos típicos |
|---|---|---|
| **Master** | Único, estrutural; cria contas e delega | Todos + administração + destinatário do resumo diário configurável |
| **Gestor** | Gere usuários que criou (vínculo `created_by`) | Operação completa conforme delegação |
| **Usuário** | Permissões pontuais delegadas | Subconjunto (ex.: só recebíveis, só obras) |

O catálogo de permissões (`permission-catalog.ts`) é granular (`ver/criar/editar` + extras como `estornar`, `pagar`), e o e-mail diário **respeita a permissão efetiva** de cada destinatário — um cuidado de segurança já correto.

---

## 3. Mapa de jornadas

### 3.1 Jornada central — "receber o aluguel do mês"

```mermaid
flowchart TD
  A["Contrato ativo\n(já tem encargos, multa, juros,\nperiodicidade, 1ª cobrança)"] --> B{"Usuário lembra\nde emitir?"}
  B -->|"manual, mês a mês"| C["Abre Cobranças → Nova cobrança"]
  C --> D["Cliente monta itens\na partir do contrato\n(revisão item a item)"]
  D --> E["POST /cobrancas\n(snapshot imutável)"]
  E --> F["Vencimento chega"]
  F --> G["Recebe no banco\n(fora do sistema)"]
  G --> H["Abre a cobrança →\nRegistrar recebimento"]
  H --> I["Aloca valor por item/parcela"]
  I --> J["Servidor deriva saldo/status"]
```

**Atritos confirmados (✅/👁️):**
- **Emissão manual e repetitiva**: o contrato já contém tudo para gerar a competência, mas o usuário abre a tela e emite uma a uma (`INTEGRACAO-MODULOS.md`, Grupo 4: "o cliente monta os candidatos localmente… o usuário revisa — D05"). Não há geração em lote nem agendada.
- **Conciliação 100% manual**: o recebimento é digitado depois que o dinheiro cai no banco. Não há importação de extrato/OFX/PIX (API bancária está explicitamente fora de escopo — Homologação 9, pendência 1).
- **Campos perdidos no recebimento**: desconto, juros, data de crédito, pagador terceiro, comprovante e conta financeira aparecem no modal mas **não são persistidos** (Grupo 4, divergências). O usuário preenche e o dado some.

### 3.2 Jornada "pagar uma conta"
Lista de despesas → Nova despesa (resolve fornecedor por nome, categoria por rótulo) → se "já paga", baixa imediata; senão, drawer → Pago. **Reabrir** estorna.
- Atrito: **não há edição de despesa** na UI (Grupo 5), **pagamento parcial e conta financeira não são expostos** e "Serviços profissionais" cai em "Outros" por falta de categoria no catálogo semeado.

### 3.3 Jornada "prestar contas ao sócio" (rateios — a mais nova)
Abas Apuração / Regras / Despesas → define % por sócio por imóvel/unidade com vigência → apura competência → fecha (versionado). **Bloqueia o fechamento se houver regra incompleta** (≠ 100%) — comportamento correto e seguro (Homologação 9 confirmou o bloqueio com 5 regras pendentes).
- Atrito: a montagem das regras é manual e por imóvel/unidade; sem assistente de "complete as regras faltantes", o usuário descobre a pendência só ao tentar fechar.

### 3.4 Atritos transversais
- **Ações que o backend já tem e a UI esconde** (👁️): `POST /recebimentos/:id/estornar`, pagamento parcial de despesa, `PATCH /despesas/:id`, recebimento por parcela de acordo. O motor existe; falta o botão.
- **Navegação em um SPA monolítico**: tudo é estado em `page.tsx`; trocar de módulo recarrega listas inteiras no cliente.
- **Sem desfazer/confirmar diferenciado**: operações irreversíveis (estorno, fechamento) e reversíveis compartilham o mesmo peso visual.

---

## 4. Problemas e gargalos

| # | Severidade | Problema | Evidência |
|---|---|---|---|
| G1 | **Alto** | Emissão de cobrança manual mês a mês, apesar de todos os dados estarem no contrato | `INTEGRACAO-MODULOS.md` Grupo 4; ausência de `GET /contratos/:id/cobrancas/previa` |
| G2 | **Alto** | Campos coletados na UI e descartados (recebimento, despesa, negociação, cobrança) | Grupos 4/5 "Divergências registradas" |
| G3 | **Alto** | `app/page.tsx` com 4.373 linhas — manutenção, performance de carga e risco de regressão | contagem de linhas confirmada |
| G4 | **Médio** | Ações suportadas pelo backend não expostas na UI (estorno, pagamento parcial, editar despesa) | Grupos 4/5 "Pendências" |
| G5 | **Médio** | Dashboard e relatórios agregam no cliente sobre a base inteira carregada | `page.tsx:1168`; cliente chama listas sem `page/limit` → servidor devolve tudo |
| G6 | **Médio** | Conciliação bancária 100% manual (sem OFX/PIX/extrato) | Homologação 9, pendência 1 |
| G7 | **Médio** | Grupo 9 (sócios/aportes) parcialmente mock neste checkout | `INTEGRACAO-MODULOS.md` Grupo 10, "Dependência externa ao grupo" |
| G8 | **Baixo** | Validação visual E2E pendente; vários fluxos só validados por HTTP | Grupo 10 ⚠️; Homologação 9 |
| G9 | **Baixo** | Enums menores que as opções da UI (tipos de unidade, formas de pagamento) | Grupos 2/3/5 |
| G10 | **Baixo** | Documentos/anexos (D16) parcialmente implementados; alguns ainda só nomes | Grupos 4/8 |

> **Observação metodológica:** não foi possível executar o app em navegador nesta sessão; os gargalos de UX acima são **observados no código** (👁️). O próprio projeto registra a mesma limitação de validação visual.

---

## 5. Melhorias nas funcionalidades existentes (por módulo)

Formato resumido — as propostas de maior impacto estão detalhadas na Seção 10 (Top 10).

- **Recebíveis** — Persistir os campos já coletados (desconto/juros/crédito/conta); expor estorno e recebimento por parcela; prévia assistida de emissão (Seção 6, A1).
- **Financeiro/Despesas** — Tela de edição de despesa (`PATCH` já existe); pagamento parcial; selecionar conta financeira (tabela `contas_financeiras` já existe no schema, subutilizada); completar o catálogo de categorias semeado.
- **Rateios** — Assistente "regras incompletas desta competência" com atalho para completar; pré-visualização do fechamento antes de confirmar.
- **Obras** — Concluir a integração do Grupo 9 (sócios/aportes) antes de qualquer auditoria "sistema completo"; expor vínculo alocação↔atividades (backend já aceita `atividadeIds`).
- **Contratos** — Expor edição/encerramento/cancelamento na UI (o modelo já suporta as transições D04); aplicar reajuste/multa/juros que hoje são só armazenados.
- **Patrimônio** — Padronizar os enums com as opções reais da UI (unidade, forma de pagamento) via migration de CHECK.
- **Relatórios** — Agendar envio de relatório por e-mail (reaproveita o pipeline do resumo diário).

---

## 6. Oportunidades de automação

### A1 — Geração assistida / em lote de cobranças (🚩 prioridade máxima)
- **Problema atual (✅):** o usuário emite cobranças manualmente, item a item, todo mês, embora o contrato já defina encargos, valores, periodicidade e regra da 1ª cobrança.
- **Funcionamento proposto:** endpoint `GET /contratos/:id/cobrancas/previa` que projeta a competência a partir do contrato; tela de "Emissão do mês" que lista todos os contratos ativos sem cobrança na competência, com os itens pré-montados para **revisão e confirmação em lote**.
- **Gatilho:** manual (botão "Gerar competência de MM/AAAA") e, numa 2ª fase, agendado mensal com fila de revisão.
- **Dados:** `contratos`, `contrato_encargos`, `contrato_unidades` (tudo já persistido).
- **Exceções:** contrato vencido/encerrado é pulado; competência já emitida é bloqueada (a unicidade contrato/competência já retorna 409); valores dúbios ficam marcados para revisão, nunca inventados.
- **Controle do usuário:** nada é emitido sem confirmação; a prévia é editável (mantém o princípio já adotado no Grupo 4).
- **Viabilidade:** **alta** — a lógica de montagem já existe no cliente; trata-se de movê-la para o servidor e adicionar seleção em lote. **Complexidade: média.**
- **Impacto:** elimina o trabalho manual mais frequente do sistema.

### A2 — Alertas e "próximas ações" dentro do app (não só por e-mail)
- Hoje o único canal proativo é o e-mail diário. A mesma lógica de "vence hoje / vencido / contrato vencendo" (já implementada em `daily-summary.service.ts`) pode alimentar um **centro de pendências** no painel e badges de atenção (o `attentionCount` já existe na sidebar de Cobranças).
- **Viabilidade: alta** (reaproveita `classify()` e os buckets). **Complexidade: baixa/média.**

### A3 — Lembrete de cobrança ao locatário (com aprovação humana)
- Gerar texto/boleto de lembrete para locatários com itens vencendo/vencidos. **Enviar é ação sensível** → sempre com confirmação explícita por envio, nunca em massa automática. O schema já guarda `canal_preferido` e `e-mail` do locatário.
- **Complexidade: média** (depende de decidir canal e de evitar misturar e-mail interno com e-mail de locatário — o código **já bloqueia** enviar resumo interno a endereço de locatário, bom sinal de maturidade).

### A4 — Conciliação assistida de recebimentos (quando houver API/OFX bancário)
- Importar extrato (OFX) e **sugerir** a conciliação com cobranças em aberto por valor/data/locatário; o usuário confirma. Depende da pendência bancária (Homologação 9). **Complexidade: alta.**

### A5 — Diário e auditoria já automáticos — expandir cobertura
- O backend já gera entradas de diário para transições de obra, atividades e pagamentos de fornecedor (Grupo 10). Estender o mesmo padrão a outros eventos relevantes é barato e aumenta a rastreabilidade.

---

## 7. Oportunidades de integração entre módulos

```mermaid
flowchart LR
  CT["Contratos"] -. "A1: gerar competência" .-> COB["Cobranças"]
  COB --> REC["Recebimentos"]
  REC -. "alimenta" .-> CAIXA["Fluxo de caixa"]
  DESP["Despesas"] --> CAIXA
  DESP -. "rateio por unidade" .-> RAT["Rateios"]
  REC -. "receita por imóvel" .-> RAT
  OBRA["Obras"] -. "contratação = despesa" .-> DESP
  CAIXA --> REL["Relatórios"]
  RAT --> REL
```

- **Contrato → Cobrança** (A1): a integração de maior valor, hoje feita manualmente.
- **Contas financeiras**: a tabela `contas_financeiras` existe mas é subutilizada; conectá-la a recebimentos/pagamentos habilita saldo por conta e conciliação (D12).
- **Obras ↔ Financeiro**: já integrado (contratação vira despesa sem poluir o livro) — bom exemplo a replicar.
- **Painel unificado**: hoje cada módulo tem sua "Visão geral"; um painel transversal (recebíveis + a pagar + obras + rateio pendente) daria o pulso completo numa tela. Reaproveita agregações já existentes.

---

## 8. Oportunidades de IA (com critério)

> Princípio: **não usar IA onde automação determinística resolve melhor, mais barato e auditável.** A maior parte das oportunidades deste produto é automação, não IA.

| Caso | Vale IA? | Justificativa | Risco | Validação |
|---|---|---|---|---|
| **Extração de dados de documentos** (contrato PDF, nota fiscal, comprovante) para pré-preencher cadastro/despesa | ✅ **Sim** | Tarefa genuinamente difícil para regras; alto ganho de tempo | Erro de leitura | Campos sempre editáveis antes de salvar; marcar "preenchido por IA" |
| **Classificação de despesa** (descrição → categoria) | ⚠️ Talvez | Um mapa de palavras-chave resolve a maioria; IA só para a cauda | Classificação errada | Sugestão, não gravação automática |
| **Resumo em linguagem natural** do painel/relatório | ⚠️ Talvez | Útil para o Master, mas os números já estão calculados | Interpretação enganosa | Texto sempre acompanhado dos números-fonte |
| **Assistente de conciliação** (casar extrato ↔ cobrança) | ❌ Preferir regras | Casamento por valor/data/nome é determinístico | — | — |
| **Previsão de inadimplência** | ❌ (por ora) | Volume de dados insuficiente; risco de viés | Alto | Não recomendado nesta fase |

**Recomendação:** a única aposta de IA de alto valor/baixo risco é a **extração de documentos** — e ela se encaixa no gap D16 (documentos) que já está no roadmap. Operações financeiras, exclusões e envios devem permanecer com automação determinística + aprovação humana + auditoria (como o sistema já faz).

---

## 9. Matriz de prioridades

| Prioridade | Melhoria | Módulo | Benefício esperado | Complexidade | Justificativa |
|---|---|---|---|---|---|
| **P0** | Concluir/trazer Grupo 9 (sócios/aportes) e validar E2E | Obras | Integridade antes de auditar "completo" | Média | O próprio projeto marca como bloqueio para auditoria final |
| **P0** | Validação visual E2E dos fluxos financeiros | Transversal | Confiança no que foi entregue | Baixa | Pendência explícita (Grupo 10/Homologação 9) |
| **P1** | A1 — Prévia/geração assistida de cobrança | Recebíveis | Elimina o trabalho mais frequente | Média | Dados já existem; maior ROI |
| **P1** | Persistir campos já coletados (recebimento/despesa) | Recebíveis/Financeiro | Fim do retrabalho e da perda de dado | Média | Divergências registradas nos Grupos 4/5 |
| **P1** | Expor ações já suportadas (estorno, parcial, editar despesa) | Recebíveis/Financeiro | Completa fluxos truncados | Baixa | Backend pronto; falta UI |
| **P1** | Refatorar `app/page.tsx` em módulos | Frontend | Manutenção, performance, menos regressão | Média/Alta | 4.373 linhas num arquivo |
| **P2** | Centro de pendências/alertas no app (A2) | Painel | Proatividade sem depender do e-mail | Baixa/Média | Reaproveita lógica do resumo diário |
| **P2** | Conectar `contas_financeiras` a movimentos | Financeiro | Saldo por conta, base p/ conciliação | Média | Tabela já existe |
| **P2** | Agendar relatório por e-mail | Relatórios | Prestação de contas automática | Baixa | Reaproveita pipeline de e-mail |
| **P3** | Extração de documentos por IA | Documentos | Pré-preenchimento de cadastros | Alta | Depende de D16 |
| **P3** | Conciliação bancária (OFX/PIX) | Recebíveis | Fim da digitação manual | Alta | Depende de API/credenciais do banco |

**Quick wins (baixo esforço, alto impacto):** expor ações já suportadas (P1), centro de alertas (P2), agendar relatório (P2), completar catálogo de categorias (G9).

---

## 10. Roadmap de evolução

```mermaid
flowchart LR
  F1["FASE 1 — Fechamento\n• Grupo 9 + E2E visual\n• Expor ações prontas\n• Persistir campos coletados"] -->
  F2["FASE 2 — Integração\n• A1 prévia de cobrança\n• contas_financeiras nos movimentos\n• Painel transversal"] -->
  F3["FASE 3 — Automação\n• Geração mensal agendada\n• Centro de alertas\n• Relatório agendado\n• Lembrete ao locatário (c/ aprovação)"] -->
  F4["FASE 4 — Inteligência\n• Extração de documentos (IA)\n• Conciliação OFX/PIX\n• Resumo em linguagem natural"]
```

- **FASE 1 — Fechamento e higiene** (dependência: nenhuma): entregar o que está prometido e truncado. Resultado: sistema auditável de ponta a ponta, sem campos descartados.
- **FASE 2 — Integração**: fazer os módulos trabalharem juntos a partir do dado que já existe. Resultado: menos digitação, mais continuidade.
- **FASE 3 — Automação**: o sistema passa a antecipar. Dependência: refatoração mínima do front para hospedar as novas telas sem inflar `page.tsx`.
- **FASE 4 — Inteligência**: IA onde ela realmente ajuda (documentos) e conciliação bancária. Dependência: D16 e API do banco.

---

## 11. Top 10 melhorias recomendadas

### MELHORIA 01 — Prévia assistida e geração em lote de cobranças
**Módulo:** Recebíveis · **Categoria:** Automação/Integração
**Situação atual (✅):** emissão manual, item a item, mês a mês; o cliente monta os candidatos localmente (Grupo 4).
**Problema:** trabalho repetitivo de alta frequência sobre dados que o sistema já tem.
**Solução:** `GET /contratos/:id/cobrancas/previa` + tela "Emissão do mês" com seleção em lote e revisão.
**Novo fluxo:** abrir Emissão do mês → ver todos os contratos ativos sem cobrança na competência → revisar/ajustar → confirmar em lote.
**Benefícios:** minutos em vez de horas; menos erro de digitação.
**Impacto:** alto · **Complexidade:** média · **Dependências:** `contratos`, `contrato_encargos` · **Riscos:** valores de reajuste/multa (D05) — tratar como revisão, nunca auto-emitir valor desconhecido.
**Critérios de aceite:** nenhuma cobrança emitida sem confirmação; unicidade contrato/competência preservada (409); itens idênticos aos do contrato.
**Evidências:** `INTEGRACAO-MODULOS.md` Grupo 4 (pendência "geração assistida").

### MELHORIA 02 — Persistir os campos já coletados na UI
**Módulo:** Recebíveis/Financeiro · **Categoria:** Funcionalidade
**Situação atual (✅):** desconto, juros, data de crédito, conta financeira, comprovante, competência são digitados e **descartados** (Grupos 4/5).
**Solução:** criar as colunas/decisões pendentes (D08/D09/D12/D16) e persistir o que a tela já pede.
**Impacto:** alto · **Complexidade:** média · **Riscos:** exige decisões de modelo (migrations à mão por causa das triggers — padrão já conhecido no projeto).
**Critérios de aceite:** todo campo visível no modal ou é persistido ou é removido da tela — nada coletado sem destino.

### MELHORIA 03 — Expor na UI as ações que o backend já suporta
**Módulo:** Recebíveis/Financeiro · **Categoria:** UX
**Situação atual (✅):** `POST /recebimentos/:id/estornar`, pagamento parcial, `PATCH /despesas/:id`, recebimento por parcela existem no servidor mas não têm botão.
**Solução:** adicionar os controles nos drawers correspondentes.
**Impacto:** médio-alto · **Complexidade:** baixa · **Riscos:** mínimos (motor pronto e testado).
**Critérios de aceite:** cada endpoint existente tem um caminho de UI; estorno pede confirmação explícita.

### MELHORIA 04 — Refatorar `app/page.tsx`
**Módulo:** Frontend · **Categoria:** Processo/Qualidade
**Situação atual (✅):** 4.373 linhas num arquivo; estado global compartilhado.
**Solução:** separar por módulo/página (as páginas já são componentes nomeados), isolar o carregamento de dados.
**Impacto:** médio (indireto no usuário: carga e estabilidade) · **Complexidade:** média/alta · **Riscos:** regressão — fazer incremental com os testes existentes como rede.
**Critérios de aceite:** nenhuma mudança de comportamento; suíte de testes verde; tempo de carga medido antes/depois.

### MELHORIA 05 — Concluir o Grupo 9 e a validação visual E2E
**Módulo:** Obras/Transversal · **Categoria:** Funcionalidade
**Situação atual (✅):** Grupo 9 (sócios/aportes) parcialmente mock; E2E visual pendente.
**Impacto:** alto (bloqueio para "sistema completo") · **Complexidade:** média.
**Critérios de aceite:** aportes pagos/estornados testados ponta a ponta; fluxos financeiros validados em navegador.

### MELHORIA 06 — Centro de pendências e alertas no app
**Módulo:** Painel · **Categoria:** Automação/UX
**Solução:** reaproveitar `classify()`/buckets do resumo diário para um painel de "o que precisa de atenção" com atalhos.
**Impacto:** médio-alto · **Complexidade:** baixa/média · **Evidência:** `daily-summary.service.ts` e `attentionCount` já existentes.

### MELHORIA 07 — Conectar `contas_financeiras` aos movimentos
**Módulo:** Financeiro · **Categoria:** Integração
**Situação atual (✅):** tabela existe; recebimento/pagamento enviam `conta = null` (D12).
**Impacto:** médio · **Complexidade:** média · **Benefício:** saldo por conta e base para conciliação.

### MELHORIA 08 — Agendar relatórios por e-mail
**Módulo:** Relatórios · **Categoria:** Automação
**Solução:** reutilizar o pipeline do resumo diário (Gmail + `systemd timer`) para enviar relatórios periódicos.
**Impacto:** médio · **Complexidade:** baixa.

### MELHORIA 09 — Aplicar os termos de contrato já armazenados
**Módulo:** Contratos · **Categoria:** Funcionalidade
**Situação atual (✅):** multa, juros, reajuste e regra da 1ª cobrança são armazenados mas **não aplicados** (Grupo 3).
**Impacto:** médio-alto · **Complexidade:** média · **Dependência:** decisões D05/D06.

### MELHORIA 10 — Extração de documentos por IA (pré-preenchimento)
**Módulo:** Documentos · **Categoria:** IA
**Solução:** ao anexar um contrato/nota/comprovante, sugerir os campos do cadastro; usuário revisa.
**Impacto:** médio · **Complexidade:** alta · **Dependência:** D16 (storage de documentos) · **Risco:** leitura incorreta → campos sempre editáveis.

---

## 12. Próximos passos técnicos (antes de implementar)

1. **Validar este diagnóstico com o usuário** e priorizar entre P0/P1 — especialmente confirmar se o Grupo 9 já foi trazido para produção (a doc indica que faltava neste checkout).
2. **Resolver as decisões pendentes de modelo** que travam a Melhoria 02: D05/D06 (regras de cobrança), D08 (pagamento parcial/competência), D09 (desconto/juros), D12 (conta financeira), D16 (documentos). São pré-requisito para parar de descartar dados.
3. **Rodar a validação visual E2E** num navegador (pendência recorrente) para converter os itens 👁️ deste relatório em ✅.
4. **Medir a carga do cliente** com a base real (69 contratos, ~7.779 pagamentos importados) para dimensionar quando a agregação client-side (G5) exigirá endpoints de agregação no servidor.
5. **Planejar a refatoração de `page.tsx`** de forma incremental, usando a suíte de testes existente como rede de segurança.
6. **Para a Melhoria 01**, especificar a prévia de competência (mover a montagem do cliente para o servidor) antes de qualquer tela em lote.

---

*Diagnóstico produzido por leitura do repositório; nenhuma alteração de código, banco ou configuração foi feita. Itens marcados 👁️ dependem de validação em runtime/navegador, que o próprio projeto registra como pendente.*
