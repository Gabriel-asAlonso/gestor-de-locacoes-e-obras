DROP TRIGGER IF EXISTS "contrato_unidades_context_update";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "contrato_unidades_identity";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "contrato_unidades_audit_update";
DROP TRIGGER IF EXISTS "contrato_unidades_audit_insert";
DROP TRIGGER IF EXISTS "contrato_unidades_audit_delete";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "contrato_unidades_rascunho_UPDATE";
--> statement-breakpoint
ALTER TABLE `contrato_unidades` ADD COLUMN `aluguel_mensal` integer;
--> statement-breakpoint
UPDATE `contrato_unidades`
SET `aluguel_mensal`=(SELECT `aluguel_mensal` FROM `contratos` WHERE `contratos`.`id`=`contrato_unidades`.`contrato_id`)
WHERE (SELECT COUNT(*) FROM `contrato_unidades` x WHERE x.`contrato_id`=`contrato_unidades`.`contrato_id`)=1;
--> statement-breakpoint
CREATE TABLE `cobranca_item_unidades` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`cobranca_item_id` text(36) NOT NULL,
	`unidade_id` text(36) NOT NULL,
	`valor` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`cobranca_item_id`) REFERENCES `cobranca_itens`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "cobranca_item_unidades_id_text" CHECK("cobranca_item_unidades"."id" IS NULL OR (typeof("cobranca_item_unidades"."id") = 'text' AND length(trim("cobranca_item_unidades"."id")) > 0)),
	CONSTRAINT "cobranca_item_unidades_id_length" CHECK("cobranca_item_unidades"."id" IS NULL OR length("cobranca_item_unidades"."id") <= 36),
	CONSTRAINT "cobranca_item_unidades_id_uuid" CHECK("cobranca_item_unidades"."id" IS NULL OR (length("cobranca_item_unidades"."id") = 36 AND substr("cobranca_item_unidades"."id",9,1) = '-' AND substr("cobranca_item_unidades"."id",14,1) = '-' AND substr("cobranca_item_unidades"."id",19,1) = '-' AND substr("cobranca_item_unidades"."id",24,1) = '-' AND length(replace("cobranca_item_unidades"."id",'-','')) = 32 AND replace("cobranca_item_unidades"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "cobranca_item_unidades_created_at_text" CHECK("cobranca_item_unidades"."created_at" IS NULL OR (typeof("cobranca_item_unidades"."created_at") = 'text' AND length(trim("cobranca_item_unidades"."created_at")) > 0)),
	CONSTRAINT "cobranca_item_unidades_created_at_length" CHECK("cobranca_item_unidades"."created_at" IS NULL OR length("cobranca_item_unidades"."created_at") <= 24),
	CONSTRAINT "cobranca_item_unidades_created_at_utc" CHECK("cobranca_item_unidades"."created_at" IS NULL OR (length("cobranca_item_unidades"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "cobranca_item_unidades"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "cobranca_item_unidades"."created_at", '+0 days') = "cobranca_item_unidades"."created_at")),
	CONSTRAINT "cobranca_item_unidades_created_by_text" CHECK("cobranca_item_unidades"."created_by" IS NULL OR (typeof("cobranca_item_unidades"."created_by") = 'text' AND length(trim("cobranca_item_unidades"."created_by")) > 0)),
	CONSTRAINT "cobranca_item_unidades_created_by_length" CHECK("cobranca_item_unidades"."created_by" IS NULL OR length("cobranca_item_unidades"."created_by") <= 36),
	CONSTRAINT "cobranca_item_unidades_created_by_uuid" CHECK("cobranca_item_unidades"."created_by" IS NULL OR (length("cobranca_item_unidades"."created_by") = 36 AND substr("cobranca_item_unidades"."created_by",9,1) = '-' AND substr("cobranca_item_unidades"."created_by",14,1) = '-' AND substr("cobranca_item_unidades"."created_by",19,1) = '-' AND substr("cobranca_item_unidades"."created_by",24,1) = '-' AND length(replace("cobranca_item_unidades"."created_by",'-','')) = 32 AND replace("cobranca_item_unidades"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "cobranca_item_unidades_cobranca_item_id_text" CHECK("cobranca_item_unidades"."cobranca_item_id" IS NULL OR (typeof("cobranca_item_unidades"."cobranca_item_id") = 'text' AND length(trim("cobranca_item_unidades"."cobranca_item_id")) > 0)),
	CONSTRAINT "cobranca_item_unidades_cobranca_item_id_length" CHECK("cobranca_item_unidades"."cobranca_item_id" IS NULL OR length("cobranca_item_unidades"."cobranca_item_id") <= 36),
	CONSTRAINT "cobranca_item_unidades_cobranca_item_id_uuid" CHECK("cobranca_item_unidades"."cobranca_item_id" IS NULL OR (length("cobranca_item_unidades"."cobranca_item_id") = 36 AND substr("cobranca_item_unidades"."cobranca_item_id",9,1) = '-' AND substr("cobranca_item_unidades"."cobranca_item_id",14,1) = '-' AND substr("cobranca_item_unidades"."cobranca_item_id",19,1) = '-' AND substr("cobranca_item_unidades"."cobranca_item_id",24,1) = '-' AND length(replace("cobranca_item_unidades"."cobranca_item_id",'-','')) = 32 AND replace("cobranca_item_unidades"."cobranca_item_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "cobranca_item_unidades_unidade_id_text" CHECK("cobranca_item_unidades"."unidade_id" IS NULL OR (typeof("cobranca_item_unidades"."unidade_id") = 'text' AND length(trim("cobranca_item_unidades"."unidade_id")) > 0)),
	CONSTRAINT "cobranca_item_unidades_unidade_id_length" CHECK("cobranca_item_unidades"."unidade_id" IS NULL OR length("cobranca_item_unidades"."unidade_id") <= 36),
	CONSTRAINT "cobranca_item_unidades_unidade_id_uuid" CHECK("cobranca_item_unidades"."unidade_id" IS NULL OR (length("cobranca_item_unidades"."unidade_id") = 36 AND substr("cobranca_item_unidades"."unidade_id",9,1) = '-' AND substr("cobranca_item_unidades"."unidade_id",14,1) = '-' AND substr("cobranca_item_unidades"."unidade_id",19,1) = '-' AND substr("cobranca_item_unidades"."unidade_id",24,1) = '-' AND length(replace("cobranca_item_unidades"."unidade_id",'-','')) = 32 AND replace("cobranca_item_unidades"."unidade_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "cobranca_item_unidades_valor_integer" CHECK("cobranca_item_unidades"."valor" IS NULL OR typeof("cobranca_item_unidades"."valor") = 'integer'),
	CONSTRAINT "cobranca_item_unidades_valor_range" CHECK("cobranca_item_unidades"."valor" IS NULL OR "cobranca_item_unidades"."valor" BETWEEN 0 AND 999999999999999),
	CONSTRAINT "cobranca_item_unidades_valor" CHECK("cobranca_item_unidades"."valor">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cobranca_item_unidades_uq` ON `cobranca_item_unidades` (`cobranca_item_id`,`unidade_id`);--> statement-breakpoint
CREATE INDEX `cobranca_item_unidades_unidade_idx` ON `cobranca_item_unidades` (`unidade_id`,`cobranca_item_id`);--> statement-breakpoint
CREATE TABLE `rateio_fechamento_versoes` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`competencia` text(7) NOT NULL,
	`versao` integer NOT NULL,
	`motivo` text,
	`snapshot_json` text NOT NULL,
	`total_receitas` integer NOT NULL,
	`total_despesas` integer NOT NULL,
	`resultado_liquido` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "rateio_fechamento_versoes_id_text" CHECK("rateio_fechamento_versoes"."id" IS NULL OR (typeof("rateio_fechamento_versoes"."id") = 'text' AND length(trim("rateio_fechamento_versoes"."id")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_id_length" CHECK("rateio_fechamento_versoes"."id" IS NULL OR length("rateio_fechamento_versoes"."id") <= 36),
	CONSTRAINT "rateio_fechamento_versoes_id_uuid" CHECK("rateio_fechamento_versoes"."id" IS NULL OR (length("rateio_fechamento_versoes"."id") = 36 AND substr("rateio_fechamento_versoes"."id",9,1) = '-' AND substr("rateio_fechamento_versoes"."id",14,1) = '-' AND substr("rateio_fechamento_versoes"."id",19,1) = '-' AND substr("rateio_fechamento_versoes"."id",24,1) = '-' AND length(replace("rateio_fechamento_versoes"."id",'-','')) = 32 AND replace("rateio_fechamento_versoes"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_fechamento_versoes_created_at_text" CHECK("rateio_fechamento_versoes"."created_at" IS NULL OR (typeof("rateio_fechamento_versoes"."created_at") = 'text' AND length(trim("rateio_fechamento_versoes"."created_at")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_created_at_length" CHECK("rateio_fechamento_versoes"."created_at" IS NULL OR length("rateio_fechamento_versoes"."created_at") <= 24),
	CONSTRAINT "rateio_fechamento_versoes_created_at_utc" CHECK("rateio_fechamento_versoes"."created_at" IS NULL OR (length("rateio_fechamento_versoes"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_fechamento_versoes"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_fechamento_versoes"."created_at", '+0 days') = "rateio_fechamento_versoes"."created_at")),
	CONSTRAINT "rateio_fechamento_versoes_created_by_text" CHECK("rateio_fechamento_versoes"."created_by" IS NULL OR (typeof("rateio_fechamento_versoes"."created_by") = 'text' AND length(trim("rateio_fechamento_versoes"."created_by")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_created_by_length" CHECK("rateio_fechamento_versoes"."created_by" IS NULL OR length("rateio_fechamento_versoes"."created_by") <= 36),
	CONSTRAINT "rateio_fechamento_versoes_created_by_uuid" CHECK("rateio_fechamento_versoes"."created_by" IS NULL OR (length("rateio_fechamento_versoes"."created_by") = 36 AND substr("rateio_fechamento_versoes"."created_by",9,1) = '-' AND substr("rateio_fechamento_versoes"."created_by",14,1) = '-' AND substr("rateio_fechamento_versoes"."created_by",19,1) = '-' AND substr("rateio_fechamento_versoes"."created_by",24,1) = '-' AND length(replace("rateio_fechamento_versoes"."created_by",'-','')) = 32 AND replace("rateio_fechamento_versoes"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_fechamento_versoes_competencia_text" CHECK("rateio_fechamento_versoes"."competencia" IS NULL OR (typeof("rateio_fechamento_versoes"."competencia") = 'text' AND length(trim("rateio_fechamento_versoes"."competencia")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_competencia_length" CHECK("rateio_fechamento_versoes"."competencia" IS NULL OR length("rateio_fechamento_versoes"."competencia") <= 7),
	CONSTRAINT "rateio_fechamento_versoes_versao_integer" CHECK("rateio_fechamento_versoes"."versao" IS NULL OR typeof("rateio_fechamento_versoes"."versao") = 'integer'),
	CONSTRAINT "rateio_fechamento_versoes_motivo_text" CHECK("rateio_fechamento_versoes"."motivo" IS NULL OR (typeof("rateio_fechamento_versoes"."motivo") = 'text' AND length(trim("rateio_fechamento_versoes"."motivo")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_snapshot_json_text" CHECK("rateio_fechamento_versoes"."snapshot_json" IS NULL OR (typeof("rateio_fechamento_versoes"."snapshot_json") = 'text' AND length(trim("rateio_fechamento_versoes"."snapshot_json")) > 0)),
	CONSTRAINT "rateio_fechamento_versoes_total_receitas_integer" CHECK("rateio_fechamento_versoes"."total_receitas" IS NULL OR typeof("rateio_fechamento_versoes"."total_receitas") = 'integer'),
	CONSTRAINT "rateio_fechamento_versoes_total_receitas_range" CHECK("rateio_fechamento_versoes"."total_receitas" IS NULL OR "rateio_fechamento_versoes"."total_receitas" BETWEEN 0 AND 999999999999999),
	CONSTRAINT "rateio_fechamento_versoes_total_despesas_integer" CHECK("rateio_fechamento_versoes"."total_despesas" IS NULL OR typeof("rateio_fechamento_versoes"."total_despesas") = 'integer'),
	CONSTRAINT "rateio_fechamento_versoes_total_despesas_range" CHECK("rateio_fechamento_versoes"."total_despesas" IS NULL OR "rateio_fechamento_versoes"."total_despesas" BETWEEN 0 AND 999999999999999),
	CONSTRAINT "rateio_fechamento_versoes_resultado_liquido_integer" CHECK("rateio_fechamento_versoes"."resultado_liquido" IS NULL OR typeof("rateio_fechamento_versoes"."resultado_liquido") = 'integer'),
	CONSTRAINT "rateio_fechamento_versoes_resultado_liquido_range" CHECK("rateio_fechamento_versoes"."resultado_liquido" IS NULL OR "rateio_fechamento_versoes"."resultado_liquido" BETWEEN -999999999999999 AND 999999999999999),
	CONSTRAINT "rateio_fechamento_versoes_competencia" CHECK("rateio_fechamento_versoes"."competencia" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND CAST(substr("rateio_fechamento_versoes"."competencia",6,2) AS INTEGER) BETWEEN 1 AND 12),
	CONSTRAINT "rateio_fechamento_versoes_versao" CHECK("rateio_fechamento_versoes"."versao">0),
	CONSTRAINT "rateio_fechamento_versoes_json" CHECK(json_valid("rateio_fechamento_versoes"."snapshot_json"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rateio_fechamento_versoes_competencia_uq` ON `rateio_fechamento_versoes` (`competencia`,`versao`);--> statement-breakpoint
CREATE INDEX `rateio_fechamento_versoes_data_idx` ON `rateio_fechamento_versoes` (`competencia`,`versao`);--> statement-breakpoint

CREATE TRIGGER "contrato_unidades_context_update" BEFORE UPDATE ON "contrato_unidades" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_identity" BEFORE UPDATE ON "contrato_unidades" WHEN NEW.contrato_id IS NOT OLD.contrato_id OR NEW.unidade_id IS NOT OLD.unidade_id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_aluguel_insert" BEFORE INSERT ON "contrato_unidades" WHEN NEW.aluguel_mensal IS NOT NULL AND (typeof(NEW.aluguel_mensal)!='integer' OR NEW.aluguel_mensal<=0 OR NEW.aluguel_mensal>999999999999999) BEGIN SELECT RAISE(ABORT, 'Aluguel por unidade deve ser positivo e armazenado em centavos'); END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_aluguel_update" BEFORE UPDATE ON "contrato_unidades" WHEN NEW.aluguel_mensal IS NOT NULL AND (typeof(NEW.aluguel_mensal)!='integer' OR NEW.aluguel_mensal<=0 OR NEW.aluguel_mensal>999999999999999) BEGIN SELECT RAISE(ABORT, 'Aluguel por unidade deve ser positivo e armazenado em centavos'); END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_audit_insert" AFTER INSERT ON "contrato_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id),'insert',motivo,NULL,json_object('created_at',NEW.created_at,'created_by',NEW.created_by,'contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id,'aluguel_mensal',NEW.aluguel_mensal) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','contrato_unidades','id',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id))) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_audit_update" AFTER UPDATE ON "contrato_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id),'update',motivo,json_object('created_at',OLD.created_at,'created_by',OLD.created_by,'contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id,'aluguel_mensal',OLD.aluguel_mensal),json_object('created_at',NEW.created_at,'created_by',NEW.created_by,'contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id,'aluguel_mensal',NEW.aluguel_mensal) FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_audit_delete" AFTER DELETE ON "contrato_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id),'delete',motivo,json_object('created_at',OLD.created_at,'created_by',OLD.created_by,'contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id,'aluguel_mensal',OLD.aluguel_mensal),NULL FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "contrato_unidades_rascunho_UPDATE" BEFORE UPDATE ON "contrato_unidades" WHEN EXISTS(SELECT 1 FROM contratos WHERE id=NEW.contrato_id AND estado!='rascunho') AND NEW.aluguel_mensal IS OLD.aluguel_mensal BEGIN SELECT RAISE(ABORT, 'Somente o valor de aluguel por unidade pode ser ajustado em contrato emitido'); END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_context_insert" BEFORE INSERT ON "cobranca_item_unidades" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_author_insert" BEFORE INSERT ON "cobranca_item_unidades" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_target_insert" BEFORE INSERT ON "cobranca_item_unidades" WHEN NOT EXISTS(SELECT 1 FROM cobranca_itens i JOIN cobrancas c ON c.id=i.cobranca_id JOIN contratos ct ON ct.id=c.contrato_id JOIN unidades u ON u.id=NEW.unidade_id WHERE i.id=NEW.cobranca_item_id AND u.imovel_id=ct.imovel_id AND EXISTS(SELECT 1 FROM contrato_unidades cu WHERE cu.contrato_id=ct.id AND cu.unidade_id=u.id)) BEGIN SELECT RAISE(ABORT, 'Unidade nao pertence ao contrato da cobranca'); END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_audit_insert" AFTER INSERT ON "cobranca_item_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'cobranca_item_unidades',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'cobranca_item_id',NEW.cobranca_item_id,'unidade_id',NEW.unidade_id,'valor',NEW.valor) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','cobranca_item_unidades','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_immutable_update" BEFORE UPDATE ON "cobranca_item_unidades" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; use estorno ou nova versao'); END;
--> statement-breakpoint
CREATE TRIGGER "cobranca_item_unidades_immutable_delete" BEFORE DELETE ON "cobranca_item_unidades" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; preserve historico'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_fechamento_versoes_context_insert" BEFORE INSERT ON "rateio_fechamento_versoes" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_fechamento_versoes_author_insert" BEFORE INSERT ON "rateio_fechamento_versoes" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_fechamento_versoes_audit_insert" AFTER INSERT ON "rateio_fechamento_versoes" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_fechamento_versoes',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'competencia',NEW.competencia,'versao',NEW.versao,'motivo',NEW.motivo,'total_receitas',NEW.total_receitas,'total_despesas',NEW.total_despesas,'resultado_liquido',NEW.resultado_liquido) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','rateio_fechamento_versoes','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_fechamento_versoes_immutable_update" BEFORE UPDATE ON "rateio_fechamento_versoes" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; crie uma nova versao do fechamento'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_fechamento_versoes_immutable_delete" BEFORE DELETE ON "rateio_fechamento_versoes" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; preserve historico'); END;
