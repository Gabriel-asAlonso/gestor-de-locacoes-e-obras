ALTER TABLE pagamentos_despesa ADD COLUMN referencia_cliente text
  CHECK (referencia_cliente IS NULL OR (typeof(referencia_cliente) = 'text' AND length(trim(referencia_cliente)) > 0 AND length(referencia_cliente) <= 100));
--> statement-breakpoint
ALTER TABLE pagamentos_despesa ADD COLUMN origem_descricao text
  CHECK (origem_descricao IS NULL OR (typeof(origem_descricao) = 'text' AND length(trim(origem_descricao)) > 0 AND length(origem_descricao) <= 200));
