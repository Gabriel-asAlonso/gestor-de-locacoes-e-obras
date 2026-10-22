PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_documento_vinculos` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`documento_id` text(36) NOT NULL,
	`papel` text NOT NULL,
	`unidade_id` text(36),
	`locatario_id` text(36),
	`contrato_id` text(36),
	`cobranca_id` text(36),
	`cobranca_item_id` text(36),
	`recebimento_id` text(36),
	`negociacao_id` text(36),
	`despesa_id` text(36),
	`pagamento_despesa_id` text(36),
	`diario_id` text(36),
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`documento_id`) REFERENCES `documentos`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`locatario_id`) REFERENCES `locatarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`contrato_id`) REFERENCES `contratos`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`cobranca_id`) REFERENCES `cobrancas`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`cobranca_item_id`) REFERENCES `cobranca_itens`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`recebimento_id`) REFERENCES `recebimentos`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`negociacao_id`) REFERENCES `negociacoes`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`despesa_id`) REFERENCES `despesas`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`pagamento_despesa_id`) REFERENCES `pagamentos_despesa`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`diario_id`) REFERENCES `obra_diario`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "documento_vinculos_id_text" CHECK("__new_documento_vinculos"."id" IS NULL OR (typeof("__new_documento_vinculos"."id") = 'text' AND length(trim("__new_documento_vinculos"."id")) > 0)),
	CONSTRAINT "documento_vinculos_id_length" CHECK("__new_documento_vinculos"."id" IS NULL OR length("__new_documento_vinculos"."id") <= 36),
	CONSTRAINT "documento_vinculos_id_uuid" CHECK("__new_documento_vinculos"."id" IS NULL OR (length("__new_documento_vinculos"."id") = 36 AND substr("__new_documento_vinculos"."id",9,1) = '-' AND substr("__new_documento_vinculos"."id",14,1) = '-' AND substr("__new_documento_vinculos"."id",19,1) = '-' AND substr("__new_documento_vinculos"."id",24,1) = '-' AND length(replace("__new_documento_vinculos"."id",'-','')) = 32 AND replace("__new_documento_vinculos"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_created_at_text" CHECK("__new_documento_vinculos"."created_at" IS NULL OR (typeof("__new_documento_vinculos"."created_at") = 'text' AND length(trim("__new_documento_vinculos"."created_at")) > 0)),
	CONSTRAINT "documento_vinculos_created_at_length" CHECK("__new_documento_vinculos"."created_at" IS NULL OR length("__new_documento_vinculos"."created_at") <= 24),
	CONSTRAINT "documento_vinculos_created_at_utc" CHECK("__new_documento_vinculos"."created_at" IS NULL OR (length("__new_documento_vinculos"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "__new_documento_vinculos"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "__new_documento_vinculos"."created_at", '+0 days') = "__new_documento_vinculos"."created_at")),
	CONSTRAINT "documento_vinculos_created_by_text" CHECK("__new_documento_vinculos"."created_by" IS NULL OR (typeof("__new_documento_vinculos"."created_by") = 'text' AND length(trim("__new_documento_vinculos"."created_by")) > 0)),
	CONSTRAINT "documento_vinculos_created_by_length" CHECK("__new_documento_vinculos"."created_by" IS NULL OR length("__new_documento_vinculos"."created_by") <= 36),
	CONSTRAINT "documento_vinculos_created_by_uuid" CHECK("__new_documento_vinculos"."created_by" IS NULL OR (length("__new_documento_vinculos"."created_by") = 36 AND substr("__new_documento_vinculos"."created_by",9,1) = '-' AND substr("__new_documento_vinculos"."created_by",14,1) = '-' AND substr("__new_documento_vinculos"."created_by",19,1) = '-' AND substr("__new_documento_vinculos"."created_by",24,1) = '-' AND length(replace("__new_documento_vinculos"."created_by",'-','')) = 32 AND replace("__new_documento_vinculos"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_documento_id_text" CHECK("__new_documento_vinculos"."documento_id" IS NULL OR (typeof("__new_documento_vinculos"."documento_id") = 'text' AND length(trim("__new_documento_vinculos"."documento_id")) > 0)),
	CONSTRAINT "documento_vinculos_documento_id_length" CHECK("__new_documento_vinculos"."documento_id" IS NULL OR length("__new_documento_vinculos"."documento_id") <= 36),
	CONSTRAINT "documento_vinculos_documento_id_uuid" CHECK("__new_documento_vinculos"."documento_id" IS NULL OR (length("__new_documento_vinculos"."documento_id") = 36 AND substr("__new_documento_vinculos"."documento_id",9,1) = '-' AND substr("__new_documento_vinculos"."documento_id",14,1) = '-' AND substr("__new_documento_vinculos"."documento_id",19,1) = '-' AND substr("__new_documento_vinculos"."documento_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."documento_id",'-','')) = 32 AND replace("__new_documento_vinculos"."documento_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_papel_text" CHECK("__new_documento_vinculos"."papel" IS NULL OR (typeof("__new_documento_vinculos"."papel") = 'text' AND length(trim("__new_documento_vinculos"."papel")) > 0)),
	CONSTRAINT "documento_vinculos_papel_domain" CHECK("__new_documento_vinculos"."papel" IS NULL OR "__new_documento_vinculos"."papel" IN ('anexo', 'contrato_assinado', 'documento_suporte', 'comprovante', 'acordo')),
	CONSTRAINT "documento_vinculos_unidade_id_text" CHECK("__new_documento_vinculos"."unidade_id" IS NULL OR (typeof("__new_documento_vinculos"."unidade_id") = 'text' AND length(trim("__new_documento_vinculos"."unidade_id")) > 0)),
	CONSTRAINT "documento_vinculos_unidade_id_length" CHECK("__new_documento_vinculos"."unidade_id" IS NULL OR length("__new_documento_vinculos"."unidade_id") <= 36),
	CONSTRAINT "documento_vinculos_unidade_id_uuid" CHECK("__new_documento_vinculos"."unidade_id" IS NULL OR (length("__new_documento_vinculos"."unidade_id") = 36 AND substr("__new_documento_vinculos"."unidade_id",9,1) = '-' AND substr("__new_documento_vinculos"."unidade_id",14,1) = '-' AND substr("__new_documento_vinculos"."unidade_id",19,1) = '-' AND substr("__new_documento_vinculos"."unidade_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."unidade_id",'-','')) = 32 AND replace("__new_documento_vinculos"."unidade_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_locatario_id_text" CHECK("__new_documento_vinculos"."locatario_id" IS NULL OR (typeof("__new_documento_vinculos"."locatario_id") = 'text' AND length(trim("__new_documento_vinculos"."locatario_id")) > 0)),
	CONSTRAINT "documento_vinculos_locatario_id_length" CHECK("__new_documento_vinculos"."locatario_id" IS NULL OR length("__new_documento_vinculos"."locatario_id") <= 36),
	CONSTRAINT "documento_vinculos_locatario_id_uuid" CHECK("__new_documento_vinculos"."locatario_id" IS NULL OR (length("__new_documento_vinculos"."locatario_id") = 36 AND substr("__new_documento_vinculos"."locatario_id",9,1) = '-' AND substr("__new_documento_vinculos"."locatario_id",14,1) = '-' AND substr("__new_documento_vinculos"."locatario_id",19,1) = '-' AND substr("__new_documento_vinculos"."locatario_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."locatario_id",'-','')) = 32 AND replace("__new_documento_vinculos"."locatario_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_contrato_id_text" CHECK("__new_documento_vinculos"."contrato_id" IS NULL OR (typeof("__new_documento_vinculos"."contrato_id") = 'text' AND length(trim("__new_documento_vinculos"."contrato_id")) > 0)),
	CONSTRAINT "documento_vinculos_contrato_id_length" CHECK("__new_documento_vinculos"."contrato_id" IS NULL OR length("__new_documento_vinculos"."contrato_id") <= 36),
	CONSTRAINT "documento_vinculos_contrato_id_uuid" CHECK("__new_documento_vinculos"."contrato_id" IS NULL OR (length("__new_documento_vinculos"."contrato_id") = 36 AND substr("__new_documento_vinculos"."contrato_id",9,1) = '-' AND substr("__new_documento_vinculos"."contrato_id",14,1) = '-' AND substr("__new_documento_vinculos"."contrato_id",19,1) = '-' AND substr("__new_documento_vinculos"."contrato_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."contrato_id",'-','')) = 32 AND replace("__new_documento_vinculos"."contrato_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_cobranca_id_text" CHECK("__new_documento_vinculos"."cobranca_id" IS NULL OR (typeof("__new_documento_vinculos"."cobranca_id") = 'text' AND length(trim("__new_documento_vinculos"."cobranca_id")) > 0)),
	CONSTRAINT "documento_vinculos_cobranca_id_length" CHECK("__new_documento_vinculos"."cobranca_id" IS NULL OR length("__new_documento_vinculos"."cobranca_id") <= 36),
	CONSTRAINT "documento_vinculos_cobranca_id_uuid" CHECK("__new_documento_vinculos"."cobranca_id" IS NULL OR (length("__new_documento_vinculos"."cobranca_id") = 36 AND substr("__new_documento_vinculos"."cobranca_id",9,1) = '-' AND substr("__new_documento_vinculos"."cobranca_id",14,1) = '-' AND substr("__new_documento_vinculos"."cobranca_id",19,1) = '-' AND substr("__new_documento_vinculos"."cobranca_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."cobranca_id",'-','')) = 32 AND replace("__new_documento_vinculos"."cobranca_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_cobranca_item_id_text" CHECK("__new_documento_vinculos"."cobranca_item_id" IS NULL OR (typeof("__new_documento_vinculos"."cobranca_item_id") = 'text' AND length(trim("__new_documento_vinculos"."cobranca_item_id")) > 0)),
	CONSTRAINT "documento_vinculos_cobranca_item_id_length" CHECK("__new_documento_vinculos"."cobranca_item_id" IS NULL OR length("__new_documento_vinculos"."cobranca_item_id") <= 36),
	CONSTRAINT "documento_vinculos_cobranca_item_id_uuid" CHECK("__new_documento_vinculos"."cobranca_item_id" IS NULL OR (length("__new_documento_vinculos"."cobranca_item_id") = 36 AND substr("__new_documento_vinculos"."cobranca_item_id",9,1) = '-' AND substr("__new_documento_vinculos"."cobranca_item_id",14,1) = '-' AND substr("__new_documento_vinculos"."cobranca_item_id",19,1) = '-' AND substr("__new_documento_vinculos"."cobranca_item_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."cobranca_item_id",'-','')) = 32 AND replace("__new_documento_vinculos"."cobranca_item_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_recebimento_id_text" CHECK("__new_documento_vinculos"."recebimento_id" IS NULL OR (typeof("__new_documento_vinculos"."recebimento_id") = 'text' AND length(trim("__new_documento_vinculos"."recebimento_id")) > 0)),
	CONSTRAINT "documento_vinculos_recebimento_id_length" CHECK("__new_documento_vinculos"."recebimento_id" IS NULL OR length("__new_documento_vinculos"."recebimento_id") <= 36),
	CONSTRAINT "documento_vinculos_recebimento_id_uuid" CHECK("__new_documento_vinculos"."recebimento_id" IS NULL OR (length("__new_documento_vinculos"."recebimento_id") = 36 AND substr("__new_documento_vinculos"."recebimento_id",9,1) = '-' AND substr("__new_documento_vinculos"."recebimento_id",14,1) = '-' AND substr("__new_documento_vinculos"."recebimento_id",19,1) = '-' AND substr("__new_documento_vinculos"."recebimento_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."recebimento_id",'-','')) = 32 AND replace("__new_documento_vinculos"."recebimento_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_negociacao_id_text" CHECK("__new_documento_vinculos"."negociacao_id" IS NULL OR (typeof("__new_documento_vinculos"."negociacao_id") = 'text' AND length(trim("__new_documento_vinculos"."negociacao_id")) > 0)),
	CONSTRAINT "documento_vinculos_negociacao_id_length" CHECK("__new_documento_vinculos"."negociacao_id" IS NULL OR length("__new_documento_vinculos"."negociacao_id") <= 36),
	CONSTRAINT "documento_vinculos_negociacao_id_uuid" CHECK("__new_documento_vinculos"."negociacao_id" IS NULL OR (length("__new_documento_vinculos"."negociacao_id") = 36 AND substr("__new_documento_vinculos"."negociacao_id",9,1) = '-' AND substr("__new_documento_vinculos"."negociacao_id",14,1) = '-' AND substr("__new_documento_vinculos"."negociacao_id",19,1) = '-' AND substr("__new_documento_vinculos"."negociacao_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."negociacao_id",'-','')) = 32 AND replace("__new_documento_vinculos"."negociacao_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_despesa_id_text" CHECK("__new_documento_vinculos"."despesa_id" IS NULL OR (typeof("__new_documento_vinculos"."despesa_id") = 'text' AND length(trim("__new_documento_vinculos"."despesa_id")) > 0)),
	CONSTRAINT "documento_vinculos_despesa_id_length" CHECK("__new_documento_vinculos"."despesa_id" IS NULL OR length("__new_documento_vinculos"."despesa_id") <= 36),
	CONSTRAINT "documento_vinculos_despesa_id_uuid" CHECK("__new_documento_vinculos"."despesa_id" IS NULL OR (length("__new_documento_vinculos"."despesa_id") = 36 AND substr("__new_documento_vinculos"."despesa_id",9,1) = '-' AND substr("__new_documento_vinculos"."despesa_id",14,1) = '-' AND substr("__new_documento_vinculos"."despesa_id",19,1) = '-' AND substr("__new_documento_vinculos"."despesa_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."despesa_id",'-','')) = 32 AND replace("__new_documento_vinculos"."despesa_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_pagamento_despesa_id_text" CHECK("__new_documento_vinculos"."pagamento_despesa_id" IS NULL OR (typeof("__new_documento_vinculos"."pagamento_despesa_id") = 'text' AND length(trim("__new_documento_vinculos"."pagamento_despesa_id")) > 0)),
	CONSTRAINT "documento_vinculos_pagamento_despesa_id_length" CHECK("__new_documento_vinculos"."pagamento_despesa_id" IS NULL OR length("__new_documento_vinculos"."pagamento_despesa_id") <= 36),
	CONSTRAINT "documento_vinculos_pagamento_despesa_id_uuid" CHECK("__new_documento_vinculos"."pagamento_despesa_id" IS NULL OR (length("__new_documento_vinculos"."pagamento_despesa_id") = 36 AND substr("__new_documento_vinculos"."pagamento_despesa_id",9,1) = '-' AND substr("__new_documento_vinculos"."pagamento_despesa_id",14,1) = '-' AND substr("__new_documento_vinculos"."pagamento_despesa_id",19,1) = '-' AND substr("__new_documento_vinculos"."pagamento_despesa_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."pagamento_despesa_id",'-','')) = 32 AND replace("__new_documento_vinculos"."pagamento_despesa_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_diario_id_text" CHECK("__new_documento_vinculos"."diario_id" IS NULL OR (typeof("__new_documento_vinculos"."diario_id") = 'text' AND length(trim("__new_documento_vinculos"."diario_id")) > 0)),
	CONSTRAINT "documento_vinculos_diario_id_length" CHECK("__new_documento_vinculos"."diario_id" IS NULL OR length("__new_documento_vinculos"."diario_id") <= 36),
	CONSTRAINT "documento_vinculos_diario_id_uuid" CHECK("__new_documento_vinculos"."diario_id" IS NULL OR (length("__new_documento_vinculos"."diario_id") = 36 AND substr("__new_documento_vinculos"."diario_id",9,1) = '-' AND substr("__new_documento_vinculos"."diario_id",14,1) = '-' AND substr("__new_documento_vinculos"."diario_id",19,1) = '-' AND substr("__new_documento_vinculos"."diario_id",24,1) = '-' AND length(replace("__new_documento_vinculos"."diario_id",'-','')) = 32 AND replace("__new_documento_vinculos"."diario_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "documento_vinculos_alvo" CHECK(("__new_documento_vinculos"."unidade_id" IS NOT NULL)+("__new_documento_vinculos"."locatario_id" IS NOT NULL)+("__new_documento_vinculos"."contrato_id" IS NOT NULL)+("__new_documento_vinculos"."cobranca_id" IS NOT NULL)+("__new_documento_vinculos"."cobranca_item_id" IS NOT NULL)+("__new_documento_vinculos"."recebimento_id" IS NOT NULL)+("__new_documento_vinculos"."negociacao_id" IS NOT NULL)+("__new_documento_vinculos"."despesa_id" IS NOT NULL)+("__new_documento_vinculos"."pagamento_despesa_id" IS NOT NULL)+("__new_documento_vinculos"."diario_id" IS NOT NULL)=1),
	CONSTRAINT "documento_vinculos_papel_alvo" CHECK(("__new_documento_vinculos"."unidade_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='anexo') OR ("__new_documento_vinculos"."locatario_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='anexo') OR ("__new_documento_vinculos"."contrato_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='contrato_assinado') OR ("__new_documento_vinculos"."cobranca_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='anexo') OR ("__new_documento_vinculos"."cobranca_item_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='documento_suporte') OR ("__new_documento_vinculos"."recebimento_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='comprovante') OR ("__new_documento_vinculos"."negociacao_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='acordo') OR ("__new_documento_vinculos"."despesa_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='anexo') OR ("__new_documento_vinculos"."pagamento_despesa_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='comprovante') OR ("__new_documento_vinculos"."diario_id" IS NOT NULL AND "__new_documento_vinculos"."papel"='anexo'))
);
--> statement-breakpoint
INSERT INTO `__new_documento_vinculos`("id", "created_at", "created_by", "documento_id", "papel", "unidade_id", "locatario_id", "contrato_id", "cobranca_id", "cobranca_item_id", "recebimento_id", "negociacao_id", "despesa_id", "pagamento_despesa_id", "diario_id") SELECT "id", "created_at", "created_by", "documento_id", CASE WHEN "pagamento_despesa_id" IS NOT NULL THEN 'comprovante' ELSE 'anexo' END, NULL, NULL, NULL, NULL, NULL, NULL, NULL, "despesa_id", "pagamento_despesa_id", "diario_id" FROM `documento_vinculos`;--> statement-breakpoint
DROP TABLE `documento_vinculos`;--> statement-breakpoint
ALTER TABLE `__new_documento_vinculos` RENAME TO `documento_vinculos`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `documento_unidade_uq` ON `documento_vinculos` (`documento_id`,`unidade_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_locatario_uq` ON `documento_vinculos` (`documento_id`,`locatario_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_contrato_uq` ON `documento_vinculos` (`documento_id`,`contrato_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_cobranca_uq` ON `documento_vinculos` (`documento_id`,`cobranca_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_cobranca_item_uq` ON `documento_vinculos` (`documento_id`,`cobranca_item_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_recebimento_uq` ON `documento_vinculos` (`documento_id`,`recebimento_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_negociacao_uq` ON `documento_vinculos` (`documento_id`,`negociacao_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_despesa_uq` ON `documento_vinculos` (`documento_id`,`despesa_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_pagamento_uq` ON `documento_vinculos` (`documento_id`,`pagamento_despesa_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `documento_diario_uq` ON `documento_vinculos` (`documento_id`,`diario_id`);--> statement-breakpoint
CREATE INDEX `documentos_por_unidade_idx` ON `documento_vinculos` (`unidade_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."unidade_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_locatario_idx` ON `documento_vinculos` (`locatario_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."locatario_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_contrato_idx` ON `documento_vinculos` (`contrato_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."contrato_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_cobranca_idx` ON `documento_vinculos` (`cobranca_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."cobranca_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_cobranca_item_idx` ON `documento_vinculos` (`cobranca_item_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."cobranca_item_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_recebimento_idx` ON `documento_vinculos` (`recebimento_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."recebimento_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_negociacao_idx` ON `documento_vinculos` (`negociacao_id`,`papel`,`documento_id`) WHERE "documento_vinculos"."negociacao_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_despesa_idx` ON `documento_vinculos` (`despesa_id`,`documento_id`) WHERE "documento_vinculos"."despesa_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_pagamento_idx` ON `documento_vinculos` (`pagamento_despesa_id`,`documento_id`) WHERE "documento_vinculos"."pagamento_despesa_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `documentos_por_diario_idx` ON `documento_vinculos` (`diario_id`,`documento_id`) WHERE "documento_vinculos"."diario_id" IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_insert" BEFORE INSERT ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_author_insert" BEFORE INSERT ON "documento_vinculos" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_insert" AFTER INSERT ON "documento_vinculos" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'documento_vinculos',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'documento_id',NEW.documento_id,'papel',NEW.papel,'unidade_id',NEW.unidade_id,'locatario_id',NEW.locatario_id,'contrato_id',NEW.contrato_id,'cobranca_id',NEW.cobranca_id,'cobranca_item_id',NEW.cobranca_item_id,'recebimento_id',NEW.recebimento_id,'negociacao_id',NEW.negociacao_id,'despesa_id',NEW.despesa_id,'pagamento_despesa_id',NEW.pagamento_despesa_id,'diario_id',NEW.diario_id) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','documento_vinculos','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_update" BEFORE UPDATE ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_immutable" BEFORE UPDATE ON "documento_vinculos" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; use estorno ou nova versao'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_update" AFTER UPDATE ON "documento_vinculos" BEGIN SELECT 1; END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_delete" BEFORE DELETE ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_preserve" BEFORE DELETE ON "documento_vinculos" BEGIN SELECT RAISE(ABORT, 'Exclusao fisica vedada; preserve historico'); END;
--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_delete" AFTER DELETE ON "documento_vinculos" BEGIN SELECT 1; END;
