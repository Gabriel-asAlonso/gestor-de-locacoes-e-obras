ALTER TABLE negociacoes ADD COLUMN motivo_outro TEXT
  CONSTRAINT "negociacoes_motivo_outro_text" CHECK(motivo_outro IS NULL OR (typeof(motivo_outro) = 'text' AND length(trim(motivo_outro)) > 0));
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN multa INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "negociacoes_multa_integer" CHECK(typeof(multa) = 'integer')
  CONSTRAINT "negociacoes_multa_range" CHECK(multa BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN juros INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "negociacoes_juros_integer" CHECK(typeof(juros) = 'integer')
  CONSTRAINT "negociacoes_juros_range" CHECK(juros BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN correcao INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "negociacoes_correcao_integer" CHECK(typeof(correcao) = 'integer')
  CONSTRAINT "negociacoes_correcao_range" CHECK(correcao BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN contato_nome TEXT(200)
  CONSTRAINT "negociacoes_contato_nome_text" CHECK(contato_nome IS NULL OR (typeof(contato_nome) = 'text' AND length(trim(contato_nome)) > 0))
  CONSTRAINT "negociacoes_contato_nome_length" CHECK(contato_nome IS NULL OR length(contato_nome) <= 200);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN contato_canal TEXT(40)
  CONSTRAINT "negociacoes_contato_canal_text" CHECK(contato_canal IS NULL OR (typeof(contato_canal) = 'text' AND length(trim(contato_canal)) > 0))
  CONSTRAINT "negociacoes_contato_canal_length" CHECK(contato_canal IS NULL OR length(contato_canal) <= 40);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN documento_nome TEXT(255)
  CONSTRAINT "negociacoes_documento_nome_text" CHECK(documento_nome IS NULL OR (typeof(documento_nome) = 'text' AND length(trim(documento_nome)) > 0))
  CONSTRAINT "negociacoes_documento_nome_length" CHECK(documento_nome IS NULL OR length(documento_nome) <= 255);
--> statement-breakpoint
ALTER TABLE negociacoes ADD COLUMN observacoes TEXT
  CONSTRAINT "negociacoes_observacoes_text" CHECK(observacoes IS NULL OR (typeof(observacoes) = 'text' AND length(trim(observacoes)) > 0));
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN data_credito TEXT(10)
  CONSTRAINT "recebimentos_data_credito_text" CHECK(data_credito IS NULL OR (typeof(data_credito) = 'text' AND length(trim(data_credito)) > 0))
  CONSTRAINT "recebimentos_data_credito_length" CHECK(data_credito IS NULL OR length(data_credito) <= 10)
  CONSTRAINT "recebimentos_data_credito_date" CHECK(data_credito IS NULL OR (length(data_credito)=10 AND data_credito GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(data_credito, '+0 days') IS NOT NULL AND date(data_credito, '+0 days') = data_credito));
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN valor_recebido INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "recebimentos_valor_recebido_integer" CHECK(typeof(valor_recebido) = 'integer')
  CONSTRAINT "recebimentos_valor_recebido_range" CHECK(valor_recebido BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN desconto INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "recebimentos_desconto_integer" CHECK(typeof(desconto) = 'integer')
  CONSTRAINT "recebimentos_desconto_range" CHECK(desconto BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN acrescimo INTEGER NOT NULL DEFAULT 0
  CONSTRAINT "recebimentos_acrescimo_integer" CHECK(typeof(acrescimo) = 'integer')
  CONSTRAINT "recebimentos_acrescimo_range" CHECK(acrescimo BETWEEN 0 AND 999999999999999);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN conta_descricao TEXT(200)
  CONSTRAINT "recebimentos_conta_descricao_text" CHECK(conta_descricao IS NULL OR (typeof(conta_descricao) = 'text' AND length(trim(conta_descricao)) > 0))
  CONSTRAINT "recebimentos_conta_descricao_length" CHECK(conta_descricao IS NULL OR length(conta_descricao) <= 200);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN pagador_descricao TEXT(200)
  CONSTRAINT "recebimentos_pagador_descricao_text" CHECK(pagador_descricao IS NULL OR (typeof(pagador_descricao) = 'text' AND length(trim(pagador_descricao)) > 0))
  CONSTRAINT "recebimentos_pagador_descricao_length" CHECK(pagador_descricao IS NULL OR length(pagador_descricao) <= 200);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN comprovante_nome TEXT(255)
  CONSTRAINT "recebimentos_comprovante_nome_text" CHECK(comprovante_nome IS NULL OR (typeof(comprovante_nome) = 'text' AND length(trim(comprovante_nome)) > 0))
  CONSTRAINT "recebimentos_comprovante_nome_length" CHECK(comprovante_nome IS NULL OR length(comprovante_nome) <= 255);
--> statement-breakpoint
ALTER TABLE recebimentos ADD COLUMN observacoes TEXT
  CONSTRAINT "recebimentos_observacoes_text" CHECK(observacoes IS NULL OR (typeof(observacoes) = 'text' AND length(trim(observacoes)) > 0));
