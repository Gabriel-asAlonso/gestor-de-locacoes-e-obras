# Locações & Recebíveis — sistema visual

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

