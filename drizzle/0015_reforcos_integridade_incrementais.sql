-- SQLite não aceita ADD CONSTRAINT em colunas existentes. Esta migração preserva
-- 0011–0013 imutáveis e aplica os mesmos reforços por gatilhos incrementais.
-- A guarda faz a atualização falhar antes de instalar os gatilhos se já houver
-- dados incompatíveis, em vez de manter silenciosamente registros inválidos.
CREATE TEMP TABLE `__integrity_guard_0015` (
  `valor` INTEGER NOT NULL CONSTRAINT `integrity_guard_0015` CHECK (`valor` = 1)
);
--> statement-breakpoint
INSERT INTO `__integrity_guard_0015` (`valor`)
SELECT 0 WHERE EXISTS (
  SELECT 1 FROM `imobiliarias`
  WHERE `observacoes` IS NOT NULL AND (typeof(`observacoes`) != 'text' OR length(trim(`observacoes`)) = 0)
);
--> statement-breakpoint
INSERT INTO `__integrity_guard_0015` (`valor`)
SELECT 0 WHERE EXISTS (
  SELECT 1 FROM `negociacoes` WHERE
    (`motivo_outro` IS NOT NULL AND (typeof(`motivo_outro`) != 'text' OR length(trim(`motivo_outro`)) = 0)) OR
    typeof(`multa`) != 'integer' OR `multa` NOT BETWEEN 0 AND 999999999999999 OR
    typeof(`juros`) != 'integer' OR `juros` NOT BETWEEN 0 AND 999999999999999 OR
    typeof(`correcao`) != 'integer' OR `correcao` NOT BETWEEN 0 AND 999999999999999 OR
    (`contato_nome` IS NOT NULL AND (typeof(`contato_nome`) != 'text' OR length(trim(`contato_nome`)) = 0 OR length(`contato_nome`) > 200)) OR
    (`contato_canal` IS NOT NULL AND (typeof(`contato_canal`) != 'text' OR length(trim(`contato_canal`)) = 0 OR length(`contato_canal`) > 40)) OR
    (`documento_nome` IS NOT NULL AND (typeof(`documento_nome`) != 'text' OR length(trim(`documento_nome`)) = 0 OR length(`documento_nome`) > 255)) OR
    (`observacoes` IS NOT NULL AND (typeof(`observacoes`) != 'text' OR length(trim(`observacoes`)) = 0))
);
--> statement-breakpoint
INSERT INTO `__integrity_guard_0015` (`valor`)
SELECT 0 WHERE EXISTS (
  SELECT 1 FROM `recebimentos` WHERE
    (`data_credito` IS NOT NULL AND (typeof(`data_credito`) != 'text' OR length(trim(`data_credito`)) = 0 OR length(`data_credito`) > 10 OR length(`data_credito`) != 10 OR `data_credito` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(`data_credito`, '+0 days') IS NULL OR date(`data_credito`, '+0 days') != `data_credito`)) OR
    typeof(`valor_recebido`) != 'integer' OR `valor_recebido` NOT BETWEEN 0 AND 999999999999999 OR
    typeof(`desconto`) != 'integer' OR `desconto` NOT BETWEEN 0 AND 999999999999999 OR
    typeof(`acrescimo`) != 'integer' OR `acrescimo` NOT BETWEEN 0 AND 999999999999999 OR
    (`conta_descricao` IS NOT NULL AND (typeof(`conta_descricao`) != 'text' OR length(trim(`conta_descricao`)) = 0 OR length(`conta_descricao`) > 200)) OR
    (`pagador_descricao` IS NOT NULL AND (typeof(`pagador_descricao`) != 'text' OR length(trim(`pagador_descricao`)) = 0 OR length(`pagador_descricao`) > 200)) OR
    (`comprovante_nome` IS NOT NULL AND (typeof(`comprovante_nome`) != 'text' OR length(trim(`comprovante_nome`)) = 0 OR length(`comprovante_nome`) > 255)) OR
    (`observacoes` IS NOT NULL AND (typeof(`observacoes`) != 'text' OR length(trim(`observacoes`)) = 0))
);
--> statement-breakpoint
INSERT INTO `__integrity_guard_0015` (`valor`)
SELECT 0 WHERE EXISTS (
  SELECT 1 FROM `despesas` WHERE
    (`competencia` IS NOT NULL AND (typeof(`competencia`) != 'text' OR length(trim(`competencia`)) = 0 OR length(`competencia`) > 7)) OR
    (`previsao_pagamento` IS NOT NULL AND (typeof(`previsao_pagamento`) != 'text' OR length(trim(`previsao_pagamento`)) = 0 OR length(`previsao_pagamento`) > 10 OR length(`previsao_pagamento`) != 10 OR `previsao_pagamento` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(`previsao_pagamento`, '+0 days') IS NULL OR date(`previsao_pagamento`, '+0 days') != `previsao_pagamento`)) OR
    (`alocacao_tipo` IS NOT NULL AND (typeof(`alocacao_tipo`) != 'text' OR length(trim(`alocacao_tipo`)) = 0 OR length(`alocacao_tipo`) > 40)) OR
    (`alocacao_referencia` IS NOT NULL AND (typeof(`alocacao_referencia`) != 'text' OR length(trim(`alocacao_referencia`)) = 0 OR length(`alocacao_referencia`) > 100)) OR
    (`tipo_lancamento` IS NOT NULL AND (typeof(`tipo_lancamento`) != 'text' OR length(trim(`tipo_lancamento`)) = 0 OR length(`tipo_lancamento`) > 40)) OR
    (`recorrencia` IS NOT NULL AND (typeof(`recorrencia`) != 'text' OR length(trim(`recorrencia`)) = 0 OR length(`recorrencia`) > 100)) OR
    (`tipo_documento` IS NOT NULL AND (typeof(`tipo_documento`) != 'text' OR length(trim(`tipo_documento`)) = 0 OR length(`tipo_documento`) > 40)) OR
    (`numero_documento` IS NOT NULL AND (typeof(`numero_documento`) != 'text' OR length(trim(`numero_documento`)) = 0 OR length(`numero_documento`) > 100)) OR
    (`data_emissao` IS NOT NULL AND (typeof(`data_emissao`) != 'text' OR length(trim(`data_emissao`)) = 0 OR length(`data_emissao`) > 10 OR length(`data_emissao`) != 10 OR `data_emissao` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(`data_emissao`, '+0 days') IS NULL OR date(`data_emissao`, '+0 days') != `data_emissao`)) OR
    (`anexo_nome` IS NOT NULL AND (typeof(`anexo_nome`) != 'text' OR length(trim(`anexo_nome`)) = 0 OR length(`anexo_nome`) > 255)) OR
    (`conta_descricao_prevista` IS NOT NULL AND (typeof(`conta_descricao_prevista`) != 'text' OR length(trim(`conta_descricao_prevista`)) = 0 OR length(`conta_descricao_prevista`) > 200))
);
--> statement-breakpoint
DROP TABLE `__integrity_guard_0015`;
--> statement-breakpoint
CREATE TRIGGER `imobiliarias_integridade_0015_insert` BEFORE INSERT ON `imobiliarias` BEGIN
  SELECT RAISE(ABORT, 'imobiliarias_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `imobiliarias_integridade_0015_update` BEFORE UPDATE ON `imobiliarias` BEGIN
  SELECT RAISE(ABORT, 'imobiliarias_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `negociacoes_integridade_0015_insert` BEFORE INSERT ON `negociacoes` BEGIN
  SELECT RAISE(ABORT, 'negociacoes_motivo_outro_text') WHERE NEW.`motivo_outro` IS NOT NULL AND (typeof(NEW.`motivo_outro`) != 'text' OR length(trim(NEW.`motivo_outro`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_multa_integer') WHERE typeof(NEW.`multa`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_multa_range') WHERE NEW.`multa` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_juros_integer') WHERE typeof(NEW.`juros`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_juros_range') WHERE NEW.`juros` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_correcao_integer') WHERE typeof(NEW.`correcao`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_correcao_range') WHERE NEW.`correcao` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_contato_nome_text') WHERE NEW.`contato_nome` IS NOT NULL AND (typeof(NEW.`contato_nome`) != 'text' OR length(trim(NEW.`contato_nome`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_contato_nome_length') WHERE NEW.`contato_nome` IS NOT NULL AND length(NEW.`contato_nome`) > 200;
  SELECT RAISE(ABORT, 'negociacoes_contato_canal_text') WHERE NEW.`contato_canal` IS NOT NULL AND (typeof(NEW.`contato_canal`) != 'text' OR length(trim(NEW.`contato_canal`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_contato_canal_length') WHERE NEW.`contato_canal` IS NOT NULL AND length(NEW.`contato_canal`) > 40;
  SELECT RAISE(ABORT, 'negociacoes_documento_nome_text') WHERE NEW.`documento_nome` IS NOT NULL AND (typeof(NEW.`documento_nome`) != 'text' OR length(trim(NEW.`documento_nome`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_documento_nome_length') WHERE NEW.`documento_nome` IS NOT NULL AND length(NEW.`documento_nome`) > 255;
  SELECT RAISE(ABORT, 'negociacoes_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `negociacoes_integridade_0015_update` BEFORE UPDATE ON `negociacoes` BEGIN
  SELECT RAISE(ABORT, 'negociacoes_motivo_outro_text') WHERE NEW.`motivo_outro` IS NOT NULL AND (typeof(NEW.`motivo_outro`) != 'text' OR length(trim(NEW.`motivo_outro`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_multa_integer') WHERE typeof(NEW.`multa`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_multa_range') WHERE NEW.`multa` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_juros_integer') WHERE typeof(NEW.`juros`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_juros_range') WHERE NEW.`juros` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_correcao_integer') WHERE typeof(NEW.`correcao`) != 'integer';
  SELECT RAISE(ABORT, 'negociacoes_correcao_range') WHERE NEW.`correcao` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'negociacoes_contato_nome_text') WHERE NEW.`contato_nome` IS NOT NULL AND (typeof(NEW.`contato_nome`) != 'text' OR length(trim(NEW.`contato_nome`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_contato_nome_length') WHERE NEW.`contato_nome` IS NOT NULL AND length(NEW.`contato_nome`) > 200;
  SELECT RAISE(ABORT, 'negociacoes_contato_canal_text') WHERE NEW.`contato_canal` IS NOT NULL AND (typeof(NEW.`contato_canal`) != 'text' OR length(trim(NEW.`contato_canal`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_contato_canal_length') WHERE NEW.`contato_canal` IS NOT NULL AND length(NEW.`contato_canal`) > 40;
  SELECT RAISE(ABORT, 'negociacoes_documento_nome_text') WHERE NEW.`documento_nome` IS NOT NULL AND (typeof(NEW.`documento_nome`) != 'text' OR length(trim(NEW.`documento_nome`)) = 0);
  SELECT RAISE(ABORT, 'negociacoes_documento_nome_length') WHERE NEW.`documento_nome` IS NOT NULL AND length(NEW.`documento_nome`) > 255;
  SELECT RAISE(ABORT, 'negociacoes_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `recebimentos_integridade_0015_insert` BEFORE INSERT ON `recebimentos` BEGIN
  SELECT RAISE(ABORT, 'recebimentos_data_credito_text') WHERE NEW.`data_credito` IS NOT NULL AND (typeof(NEW.`data_credito`) != 'text' OR length(trim(NEW.`data_credito`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_data_credito_length') WHERE NEW.`data_credito` IS NOT NULL AND length(NEW.`data_credito`) > 10;
  SELECT RAISE(ABORT, 'recebimentos_data_credito_date') WHERE NEW.`data_credito` IS NOT NULL AND (length(NEW.`data_credito`) != 10 OR NEW.`data_credito` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`data_credito`, '+0 days') IS NULL OR date(NEW.`data_credito`, '+0 days') != NEW.`data_credito`);
  SELECT RAISE(ABORT, 'recebimentos_valor_recebido_integer') WHERE typeof(NEW.`valor_recebido`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_valor_recebido_range') WHERE NEW.`valor_recebido` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_desconto_integer') WHERE typeof(NEW.`desconto`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_desconto_range') WHERE NEW.`desconto` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_acrescimo_integer') WHERE typeof(NEW.`acrescimo`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_acrescimo_range') WHERE NEW.`acrescimo` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_conta_descricao_text') WHERE NEW.`conta_descricao` IS NOT NULL AND (typeof(NEW.`conta_descricao`) != 'text' OR length(trim(NEW.`conta_descricao`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_conta_descricao_length') WHERE NEW.`conta_descricao` IS NOT NULL AND length(NEW.`conta_descricao`) > 200;
  SELECT RAISE(ABORT, 'recebimentos_pagador_descricao_text') WHERE NEW.`pagador_descricao` IS NOT NULL AND (typeof(NEW.`pagador_descricao`) != 'text' OR length(trim(NEW.`pagador_descricao`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_pagador_descricao_length') WHERE NEW.`pagador_descricao` IS NOT NULL AND length(NEW.`pagador_descricao`) > 200;
  SELECT RAISE(ABORT, 'recebimentos_comprovante_nome_text') WHERE NEW.`comprovante_nome` IS NOT NULL AND (typeof(NEW.`comprovante_nome`) != 'text' OR length(trim(NEW.`comprovante_nome`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_comprovante_nome_length') WHERE NEW.`comprovante_nome` IS NOT NULL AND length(NEW.`comprovante_nome`) > 255;
  SELECT RAISE(ABORT, 'recebimentos_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `recebimentos_integridade_0015_update` BEFORE UPDATE ON `recebimentos` BEGIN
  SELECT RAISE(ABORT, 'recebimentos_data_credito_text') WHERE NEW.`data_credito` IS NOT NULL AND (typeof(NEW.`data_credito`) != 'text' OR length(trim(NEW.`data_credito`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_data_credito_length') WHERE NEW.`data_credito` IS NOT NULL AND length(NEW.`data_credito`) > 10;
  SELECT RAISE(ABORT, 'recebimentos_data_credito_date') WHERE NEW.`data_credito` IS NOT NULL AND (length(NEW.`data_credito`) != 10 OR NEW.`data_credito` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`data_credito`, '+0 days') IS NULL OR date(NEW.`data_credito`, '+0 days') != NEW.`data_credito`);
  SELECT RAISE(ABORT, 'recebimentos_valor_recebido_integer') WHERE typeof(NEW.`valor_recebido`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_valor_recebido_range') WHERE NEW.`valor_recebido` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_desconto_integer') WHERE typeof(NEW.`desconto`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_desconto_range') WHERE NEW.`desconto` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_acrescimo_integer') WHERE typeof(NEW.`acrescimo`) != 'integer';
  SELECT RAISE(ABORT, 'recebimentos_acrescimo_range') WHERE NEW.`acrescimo` NOT BETWEEN 0 AND 999999999999999;
  SELECT RAISE(ABORT, 'recebimentos_conta_descricao_text') WHERE NEW.`conta_descricao` IS NOT NULL AND (typeof(NEW.`conta_descricao`) != 'text' OR length(trim(NEW.`conta_descricao`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_conta_descricao_length') WHERE NEW.`conta_descricao` IS NOT NULL AND length(NEW.`conta_descricao`) > 200;
  SELECT RAISE(ABORT, 'recebimentos_pagador_descricao_text') WHERE NEW.`pagador_descricao` IS NOT NULL AND (typeof(NEW.`pagador_descricao`) != 'text' OR length(trim(NEW.`pagador_descricao`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_pagador_descricao_length') WHERE NEW.`pagador_descricao` IS NOT NULL AND length(NEW.`pagador_descricao`) > 200;
  SELECT RAISE(ABORT, 'recebimentos_comprovante_nome_text') WHERE NEW.`comprovante_nome` IS NOT NULL AND (typeof(NEW.`comprovante_nome`) != 'text' OR length(trim(NEW.`comprovante_nome`)) = 0);
  SELECT RAISE(ABORT, 'recebimentos_comprovante_nome_length') WHERE NEW.`comprovante_nome` IS NOT NULL AND length(NEW.`comprovante_nome`) > 255;
  SELECT RAISE(ABORT, 'recebimentos_observacoes_text') WHERE NEW.`observacoes` IS NOT NULL AND (typeof(NEW.`observacoes`) != 'text' OR length(trim(NEW.`observacoes`)) = 0);
END;
--> statement-breakpoint
CREATE TRIGGER `despesas_integridade_0015_insert` BEFORE INSERT ON `despesas` BEGIN
  SELECT RAISE(ABORT, 'despesas_competencia_text') WHERE NEW.`competencia` IS NOT NULL AND (typeof(NEW.`competencia`) != 'text' OR length(trim(NEW.`competencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_competencia_length') WHERE NEW.`competencia` IS NOT NULL AND length(NEW.`competencia`) > 7;
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_text') WHERE NEW.`previsao_pagamento` IS NOT NULL AND (typeof(NEW.`previsao_pagamento`) != 'text' OR length(trim(NEW.`previsao_pagamento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_length') WHERE NEW.`previsao_pagamento` IS NOT NULL AND length(NEW.`previsao_pagamento`) > 10;
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_date') WHERE NEW.`previsao_pagamento` IS NOT NULL AND (length(NEW.`previsao_pagamento`) != 10 OR NEW.`previsao_pagamento` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`previsao_pagamento`, '+0 days') IS NULL OR date(NEW.`previsao_pagamento`, '+0 days') != NEW.`previsao_pagamento`);
  SELECT RAISE(ABORT, 'despesas_alocacao_tipo_text') WHERE NEW.`alocacao_tipo` IS NOT NULL AND (typeof(NEW.`alocacao_tipo`) != 'text' OR length(trim(NEW.`alocacao_tipo`)) = 0);
  SELECT RAISE(ABORT, 'despesas_alocacao_tipo_length') WHERE NEW.`alocacao_tipo` IS NOT NULL AND length(NEW.`alocacao_tipo`) > 40;
  SELECT RAISE(ABORT, 'despesas_alocacao_referencia_text') WHERE NEW.`alocacao_referencia` IS NOT NULL AND (typeof(NEW.`alocacao_referencia`) != 'text' OR length(trim(NEW.`alocacao_referencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_alocacao_referencia_length') WHERE NEW.`alocacao_referencia` IS NOT NULL AND length(NEW.`alocacao_referencia`) > 100;
  SELECT RAISE(ABORT, 'despesas_tipo_lancamento_text') WHERE NEW.`tipo_lancamento` IS NOT NULL AND (typeof(NEW.`tipo_lancamento`) != 'text' OR length(trim(NEW.`tipo_lancamento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_tipo_lancamento_length') WHERE NEW.`tipo_lancamento` IS NOT NULL AND length(NEW.`tipo_lancamento`) > 40;
  SELECT RAISE(ABORT, 'despesas_recorrencia_text') WHERE NEW.`recorrencia` IS NOT NULL AND (typeof(NEW.`recorrencia`) != 'text' OR length(trim(NEW.`recorrencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_recorrencia_length') WHERE NEW.`recorrencia` IS NOT NULL AND length(NEW.`recorrencia`) > 100;
  SELECT RAISE(ABORT, 'despesas_tipo_documento_text') WHERE NEW.`tipo_documento` IS NOT NULL AND (typeof(NEW.`tipo_documento`) != 'text' OR length(trim(NEW.`tipo_documento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_tipo_documento_length') WHERE NEW.`tipo_documento` IS NOT NULL AND length(NEW.`tipo_documento`) > 40;
  SELECT RAISE(ABORT, 'despesas_numero_documento_text') WHERE NEW.`numero_documento` IS NOT NULL AND (typeof(NEW.`numero_documento`) != 'text' OR length(trim(NEW.`numero_documento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_numero_documento_length') WHERE NEW.`numero_documento` IS NOT NULL AND length(NEW.`numero_documento`) > 100;
  SELECT RAISE(ABORT, 'despesas_data_emissao_text') WHERE NEW.`data_emissao` IS NOT NULL AND (typeof(NEW.`data_emissao`) != 'text' OR length(trim(NEW.`data_emissao`)) = 0);
  SELECT RAISE(ABORT, 'despesas_data_emissao_length') WHERE NEW.`data_emissao` IS NOT NULL AND length(NEW.`data_emissao`) > 10;
  SELECT RAISE(ABORT, 'despesas_data_emissao_date') WHERE NEW.`data_emissao` IS NOT NULL AND (length(NEW.`data_emissao`) != 10 OR NEW.`data_emissao` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`data_emissao`, '+0 days') IS NULL OR date(NEW.`data_emissao`, '+0 days') != NEW.`data_emissao`);
  SELECT RAISE(ABORT, 'despesas_anexo_nome_text') WHERE NEW.`anexo_nome` IS NOT NULL AND (typeof(NEW.`anexo_nome`) != 'text' OR length(trim(NEW.`anexo_nome`)) = 0);
  SELECT RAISE(ABORT, 'despesas_anexo_nome_length') WHERE NEW.`anexo_nome` IS NOT NULL AND length(NEW.`anexo_nome`) > 255;
  SELECT RAISE(ABORT, 'despesas_conta_descricao_prevista_text') WHERE NEW.`conta_descricao_prevista` IS NOT NULL AND (typeof(NEW.`conta_descricao_prevista`) != 'text' OR length(trim(NEW.`conta_descricao_prevista`)) = 0);
  SELECT RAISE(ABORT, 'despesas_conta_descricao_prevista_length') WHERE NEW.`conta_descricao_prevista` IS NOT NULL AND length(NEW.`conta_descricao_prevista`) > 200;
END;
--> statement-breakpoint
CREATE TRIGGER `despesas_integridade_0015_update` BEFORE UPDATE ON `despesas` BEGIN
  SELECT RAISE(ABORT, 'despesas_competencia_text') WHERE NEW.`competencia` IS NOT NULL AND (typeof(NEW.`competencia`) != 'text' OR length(trim(NEW.`competencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_competencia_length') WHERE NEW.`competencia` IS NOT NULL AND length(NEW.`competencia`) > 7;
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_text') WHERE NEW.`previsao_pagamento` IS NOT NULL AND (typeof(NEW.`previsao_pagamento`) != 'text' OR length(trim(NEW.`previsao_pagamento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_length') WHERE NEW.`previsao_pagamento` IS NOT NULL AND length(NEW.`previsao_pagamento`) > 10;
  SELECT RAISE(ABORT, 'despesas_previsao_pagamento_date') WHERE NEW.`previsao_pagamento` IS NOT NULL AND (length(NEW.`previsao_pagamento`) != 10 OR NEW.`previsao_pagamento` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`previsao_pagamento`, '+0 days') IS NULL OR date(NEW.`previsao_pagamento`, '+0 days') != NEW.`previsao_pagamento`);
  SELECT RAISE(ABORT, 'despesas_alocacao_tipo_text') WHERE NEW.`alocacao_tipo` IS NOT NULL AND (typeof(NEW.`alocacao_tipo`) != 'text' OR length(trim(NEW.`alocacao_tipo`)) = 0);
  SELECT RAISE(ABORT, 'despesas_alocacao_tipo_length') WHERE NEW.`alocacao_tipo` IS NOT NULL AND length(NEW.`alocacao_tipo`) > 40;
  SELECT RAISE(ABORT, 'despesas_alocacao_referencia_text') WHERE NEW.`alocacao_referencia` IS NOT NULL AND (typeof(NEW.`alocacao_referencia`) != 'text' OR length(trim(NEW.`alocacao_referencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_alocacao_referencia_length') WHERE NEW.`alocacao_referencia` IS NOT NULL AND length(NEW.`alocacao_referencia`) > 100;
  SELECT RAISE(ABORT, 'despesas_tipo_lancamento_text') WHERE NEW.`tipo_lancamento` IS NOT NULL AND (typeof(NEW.`tipo_lancamento`) != 'text' OR length(trim(NEW.`tipo_lancamento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_tipo_lancamento_length') WHERE NEW.`tipo_lancamento` IS NOT NULL AND length(NEW.`tipo_lancamento`) > 40;
  SELECT RAISE(ABORT, 'despesas_recorrencia_text') WHERE NEW.`recorrencia` IS NOT NULL AND (typeof(NEW.`recorrencia`) != 'text' OR length(trim(NEW.`recorrencia`)) = 0);
  SELECT RAISE(ABORT, 'despesas_recorrencia_length') WHERE NEW.`recorrencia` IS NOT NULL AND length(NEW.`recorrencia`) > 100;
  SELECT RAISE(ABORT, 'despesas_tipo_documento_text') WHERE NEW.`tipo_documento` IS NOT NULL AND (typeof(NEW.`tipo_documento`) != 'text' OR length(trim(NEW.`tipo_documento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_tipo_documento_length') WHERE NEW.`tipo_documento` IS NOT NULL AND length(NEW.`tipo_documento`) > 40;
  SELECT RAISE(ABORT, 'despesas_numero_documento_text') WHERE NEW.`numero_documento` IS NOT NULL AND (typeof(NEW.`numero_documento`) != 'text' OR length(trim(NEW.`numero_documento`)) = 0);
  SELECT RAISE(ABORT, 'despesas_numero_documento_length') WHERE NEW.`numero_documento` IS NOT NULL AND length(NEW.`numero_documento`) > 100;
  SELECT RAISE(ABORT, 'despesas_data_emissao_text') WHERE NEW.`data_emissao` IS NOT NULL AND (typeof(NEW.`data_emissao`) != 'text' OR length(trim(NEW.`data_emissao`)) = 0);
  SELECT RAISE(ABORT, 'despesas_data_emissao_length') WHERE NEW.`data_emissao` IS NOT NULL AND length(NEW.`data_emissao`) > 10;
  SELECT RAISE(ABORT, 'despesas_data_emissao_date') WHERE NEW.`data_emissao` IS NOT NULL AND (length(NEW.`data_emissao`) != 10 OR NEW.`data_emissao` NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' OR date(NEW.`data_emissao`, '+0 days') IS NULL OR date(NEW.`data_emissao`, '+0 days') != NEW.`data_emissao`);
  SELECT RAISE(ABORT, 'despesas_anexo_nome_text') WHERE NEW.`anexo_nome` IS NOT NULL AND (typeof(NEW.`anexo_nome`) != 'text' OR length(trim(NEW.`anexo_nome`)) = 0);
  SELECT RAISE(ABORT, 'despesas_anexo_nome_length') WHERE NEW.`anexo_nome` IS NOT NULL AND length(NEW.`anexo_nome`) > 255;
  SELECT RAISE(ABORT, 'despesas_conta_descricao_prevista_text') WHERE NEW.`conta_descricao_prevista` IS NOT NULL AND (typeof(NEW.`conta_descricao_prevista`) != 'text' OR length(trim(NEW.`conta_descricao_prevista`)) = 0);
  SELECT RAISE(ABORT, 'despesas_conta_descricao_prevista_length') WHERE NEW.`conta_descricao_prevista` IS NOT NULL AND length(NEW.`conta_descricao_prevista`) > 200;
END;
