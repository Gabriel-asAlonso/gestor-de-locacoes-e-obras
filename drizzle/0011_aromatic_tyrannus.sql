ALTER TABLE imobiliarias ADD COLUMN observacoes TEXT
  CONSTRAINT "imobiliarias_observacoes_text"
  CHECK(observacoes IS NULL OR (typeof(observacoes) = 'text' AND length(trim(observacoes)) > 0));
