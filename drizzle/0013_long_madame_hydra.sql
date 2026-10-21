ALTER TABLE despesas ADD COLUMN competencia TEXT(7)
  CONSTRAINT "despesas_competencia_text" CHECK(competencia IS NULL OR (typeof(competencia) = 'text' AND length(trim(competencia)) > 0))
  CONSTRAINT "despesas_competencia_length" CHECK(competencia IS NULL OR length(competencia) <= 7);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN previsao_pagamento TEXT(10)
  CONSTRAINT "despesas_previsao_pagamento_text" CHECK(previsao_pagamento IS NULL OR (typeof(previsao_pagamento) = 'text' AND length(trim(previsao_pagamento)) > 0))
  CONSTRAINT "despesas_previsao_pagamento_length" CHECK(previsao_pagamento IS NULL OR length(previsao_pagamento) <= 10)
  CONSTRAINT "despesas_previsao_pagamento_date" CHECK(previsao_pagamento IS NULL OR (length(previsao_pagamento)=10 AND previsao_pagamento GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(previsao_pagamento, '+0 days') IS NOT NULL AND date(previsao_pagamento, '+0 days') = previsao_pagamento));
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN alocacao_tipo TEXT(40)
  CONSTRAINT "despesas_alocacao_tipo_text" CHECK(alocacao_tipo IS NULL OR (typeof(alocacao_tipo) = 'text' AND length(trim(alocacao_tipo)) > 0))
  CONSTRAINT "despesas_alocacao_tipo_length" CHECK(alocacao_tipo IS NULL OR length(alocacao_tipo) <= 40);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN alocacao_referencia TEXT(100)
  CONSTRAINT "despesas_alocacao_referencia_text" CHECK(alocacao_referencia IS NULL OR (typeof(alocacao_referencia) = 'text' AND length(trim(alocacao_referencia)) > 0))
  CONSTRAINT "despesas_alocacao_referencia_length" CHECK(alocacao_referencia IS NULL OR length(alocacao_referencia) <= 100);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN tipo_lancamento TEXT(40)
  CONSTRAINT "despesas_tipo_lancamento_text" CHECK(tipo_lancamento IS NULL OR (typeof(tipo_lancamento) = 'text' AND length(trim(tipo_lancamento)) > 0))
  CONSTRAINT "despesas_tipo_lancamento_length" CHECK(tipo_lancamento IS NULL OR length(tipo_lancamento) <= 40);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN recorrencia TEXT(100)
  CONSTRAINT "despesas_recorrencia_text" CHECK(recorrencia IS NULL OR (typeof(recorrencia) = 'text' AND length(trim(recorrencia)) > 0))
  CONSTRAINT "despesas_recorrencia_length" CHECK(recorrencia IS NULL OR length(recorrencia) <= 100);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN tipo_documento TEXT(40)
  CONSTRAINT "despesas_tipo_documento_text" CHECK(tipo_documento IS NULL OR (typeof(tipo_documento) = 'text' AND length(trim(tipo_documento)) > 0))
  CONSTRAINT "despesas_tipo_documento_length" CHECK(tipo_documento IS NULL OR length(tipo_documento) <= 40);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN numero_documento TEXT(100)
  CONSTRAINT "despesas_numero_documento_text" CHECK(numero_documento IS NULL OR (typeof(numero_documento) = 'text' AND length(trim(numero_documento)) > 0))
  CONSTRAINT "despesas_numero_documento_length" CHECK(numero_documento IS NULL OR length(numero_documento) <= 100);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN data_emissao TEXT(10)
  CONSTRAINT "despesas_data_emissao_text" CHECK(data_emissao IS NULL OR (typeof(data_emissao) = 'text' AND length(trim(data_emissao)) > 0))
  CONSTRAINT "despesas_data_emissao_length" CHECK(data_emissao IS NULL OR length(data_emissao) <= 10)
  CONSTRAINT "despesas_data_emissao_date" CHECK(data_emissao IS NULL OR (length(data_emissao)=10 AND data_emissao GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(data_emissao, '+0 days') IS NOT NULL AND date(data_emissao, '+0 days') = data_emissao));
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN anexo_nome TEXT(255)
  CONSTRAINT "despesas_anexo_nome_text" CHECK(anexo_nome IS NULL OR (typeof(anexo_nome) = 'text' AND length(trim(anexo_nome)) > 0))
  CONSTRAINT "despesas_anexo_nome_length" CHECK(anexo_nome IS NULL OR length(anexo_nome) <= 255);
--> statement-breakpoint
ALTER TABLE despesas ADD COLUMN conta_descricao_prevista TEXT(200)
  CONSTRAINT "despesas_conta_descricao_prevista_text" CHECK(conta_descricao_prevista IS NULL OR (typeof(conta_descricao_prevista) = 'text' AND length(trim(conta_descricao_prevista)) > 0))
  CONSTRAINT "despesas_conta_descricao_prevista_length" CHECK(conta_descricao_prevista IS NULL OR length(conta_descricao_prevista) <= 200);
