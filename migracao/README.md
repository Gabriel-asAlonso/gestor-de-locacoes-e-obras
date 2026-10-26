# Migração de dados do cliente

Importa os cadastros extraídos dos arquivos enviados pelo cliente (contratos em PDF e planilhas) e grava, junto, as
**pendências de migração** — o que não coube no sistema, divergências entre contrato e planilha, dados ausentes.
As pendências aparecem em **Administração → Migrações** (permissões `migracoes:ler` e `migracoes:resolver`).

## Conteúdo

- `dados/` (fora do git — contém CPFs, endereços e garantias dos contratos):
  - `gerar-lote-cliente-2026-10.mjs`: dados extraídos à mão dos arquivos; gera o JSON.
  - `lote-cliente-2026-10.json`: lote pronto para importar.
- Lógica do importador: `server/migration-issues/import-batch.ts`; CLI: `scripts/import-migracao.mjs`.

Lote `cliente-2026-10`: 10 carteiras, 14 imóveis, 22 unidades, 19 locatários, 19 contratos e 99 pendências.
As obras (Joaquina e Zarif) e os recebimentos de 2026 **não** foram importados — estão listados como pendências.

## Como importar no banco oficial

1. Garanta um backup do arquivo SQLite de destino (`DATABASE_PATH`).
2. Aplique as migrations pendentes (o lote exige a 0014 `migracao_pendencias`): `npm run db:migrate`.
3. Simule (não grava nada) e confira o plano:

   ```bash
   npm run db:import
   ```

4. Grave:

   ```bash
   npm run db:import -- --apply
   ```

A importação é idempotente: carteiras/imóveis/unidades são reaproveitados pelo nome, locatários pelo CPF/CNPJ,
contratos por imóvel + locatário + início e pendências pelo código. Se for interrompida, basta repetir.
Ela é **aditiva e preservadora**: reimportar não exclui nem altera os cadastros operacionais que já existirem,
inclusive quando o lote antigo trouxer `sincronizar: true`. Informações provisórias e pendências são intencionais
nesta pré-importação; o cliente deve completá-las nas telas do sistema após a entrada em produção.
Para gerar o JSON de novo após corrigir dados: `node migracao/dados/gerar-lote-cliente-2026-10.mjs`
(novas pendências sempre no fim da lista, para não mudar os códigos já importados).

Os valores de aluguel cadastrados são os do **documento** (valor original). Onde a planilha de 2026 mostra outro valor,
há uma pendência de divergência ligada ao contrato (`registro_codigo`).
