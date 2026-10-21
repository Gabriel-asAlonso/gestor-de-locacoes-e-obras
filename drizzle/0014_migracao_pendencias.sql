CREATE TABLE `migracao_pendencias` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`codigo` text(32) NOT NULL,
	`lote` text(40) NOT NULL,
	`categoria` text NOT NULL,
	`severidade` text DEFAULT 'atencao' NOT NULL,
	`titulo` text(200) NOT NULL,
	`descricao` text NOT NULL,
	`arquivo` text(255),
	`referencia` text(200),
	`entidade` text(64),
	`registro_codigo` text(32),
	`acao_sugerida` text,
	`resolvida_em` text(24),
	`resolvida_por` text(36),
	`resolucao` text,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`resolvida_por`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "migracao_pendencias_id_text" CHECK("migracao_pendencias"."id" IS NULL OR (typeof("migracao_pendencias"."id") = 'text' AND length(trim("migracao_pendencias"."id")) > 0)),
	CONSTRAINT "migracao_pendencias_id_length" CHECK("migracao_pendencias"."id" IS NULL OR length("migracao_pendencias"."id") <= 36),
	CONSTRAINT "migracao_pendencias_id_uuid" CHECK("migracao_pendencias"."id" IS NULL OR (length("migracao_pendencias"."id") = 36 AND substr("migracao_pendencias"."id",9,1) = '-' AND substr("migracao_pendencias"."id",14,1) = '-' AND substr("migracao_pendencias"."id",19,1) = '-' AND substr("migracao_pendencias"."id",24,1) = '-' AND length(replace("migracao_pendencias"."id",'-','')) = 32 AND replace("migracao_pendencias"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "migracao_pendencias_created_at_text" CHECK("migracao_pendencias"."created_at" IS NULL OR (typeof("migracao_pendencias"."created_at") = 'text' AND length(trim("migracao_pendencias"."created_at")) > 0)),
	CONSTRAINT "migracao_pendencias_created_at_length" CHECK("migracao_pendencias"."created_at" IS NULL OR length("migracao_pendencias"."created_at") <= 24),
	CONSTRAINT "migracao_pendencias_created_at_utc" CHECK("migracao_pendencias"."created_at" IS NULL OR (length("migracao_pendencias"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."created_at", '+0 days') = "migracao_pendencias"."created_at")),
	CONSTRAINT "migracao_pendencias_created_by_text" CHECK("migracao_pendencias"."created_by" IS NULL OR (typeof("migracao_pendencias"."created_by") = 'text' AND length(trim("migracao_pendencias"."created_by")) > 0)),
	CONSTRAINT "migracao_pendencias_created_by_length" CHECK("migracao_pendencias"."created_by" IS NULL OR length("migracao_pendencias"."created_by") <= 36),
	CONSTRAINT "migracao_pendencias_created_by_uuid" CHECK("migracao_pendencias"."created_by" IS NULL OR (length("migracao_pendencias"."created_by") = 36 AND substr("migracao_pendencias"."created_by",9,1) = '-' AND substr("migracao_pendencias"."created_by",14,1) = '-' AND substr("migracao_pendencias"."created_by",19,1) = '-' AND substr("migracao_pendencias"."created_by",24,1) = '-' AND length(replace("migracao_pendencias"."created_by",'-','')) = 32 AND replace("migracao_pendencias"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "migracao_pendencias_updated_at_text" CHECK("migracao_pendencias"."updated_at" IS NULL OR (typeof("migracao_pendencias"."updated_at") = 'text' AND length(trim("migracao_pendencias"."updated_at")) > 0)),
	CONSTRAINT "migracao_pendencias_updated_at_length" CHECK("migracao_pendencias"."updated_at" IS NULL OR length("migracao_pendencias"."updated_at") <= 24),
	CONSTRAINT "migracao_pendencias_updated_at_utc" CHECK("migracao_pendencias"."updated_at" IS NULL OR (length("migracao_pendencias"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."updated_at", '+0 days') = "migracao_pendencias"."updated_at")),
	CONSTRAINT "migracao_pendencias_updated_by_text" CHECK("migracao_pendencias"."updated_by" IS NULL OR (typeof("migracao_pendencias"."updated_by") = 'text' AND length(trim("migracao_pendencias"."updated_by")) > 0)),
	CONSTRAINT "migracao_pendencias_updated_by_length" CHECK("migracao_pendencias"."updated_by" IS NULL OR length("migracao_pendencias"."updated_by") <= 36),
	CONSTRAINT "migracao_pendencias_updated_by_uuid" CHECK("migracao_pendencias"."updated_by" IS NULL OR (length("migracao_pendencias"."updated_by") = 36 AND substr("migracao_pendencias"."updated_by",9,1) = '-' AND substr("migracao_pendencias"."updated_by",14,1) = '-' AND substr("migracao_pendencias"."updated_by",19,1) = '-' AND substr("migracao_pendencias"."updated_by",24,1) = '-' AND length(replace("migracao_pendencias"."updated_by",'-','')) = 32 AND replace("migracao_pendencias"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "migracao_pendencias_codigo_text" CHECK("migracao_pendencias"."codigo" IS NULL OR (typeof("migracao_pendencias"."codigo") = 'text' AND length(trim("migracao_pendencias"."codigo")) > 0)),
	CONSTRAINT "migracao_pendencias_codigo_length" CHECK("migracao_pendencias"."codigo" IS NULL OR length("migracao_pendencias"."codigo") <= 32),
	CONSTRAINT "migracao_pendencias_lote_text" CHECK("migracao_pendencias"."lote" IS NULL OR (typeof("migracao_pendencias"."lote") = 'text' AND length(trim("migracao_pendencias"."lote")) > 0)),
	CONSTRAINT "migracao_pendencias_lote_length" CHECK("migracao_pendencias"."lote" IS NULL OR length("migracao_pendencias"."lote") <= 40),
	CONSTRAINT "migracao_pendencias_categoria_text" CHECK("migracao_pendencias"."categoria" IS NULL OR (typeof("migracao_pendencias"."categoria") = 'text' AND length(trim("migracao_pendencias"."categoria")) > 0)),
	CONSTRAINT "migracao_pendencias_categoria_domain" CHECK("migracao_pendencias"."categoria" IS NULL OR "migracao_pendencias"."categoria" IN ('sem_local', 'divergencia', 'dado_ausente', 'documento', 'qualidade_planilha')),
	CONSTRAINT "migracao_pendencias_severidade_text" CHECK("migracao_pendencias"."severidade" IS NULL OR (typeof("migracao_pendencias"."severidade") = 'text' AND length(trim("migracao_pendencias"."severidade")) > 0)),
	CONSTRAINT "migracao_pendencias_severidade_domain" CHECK("migracao_pendencias"."severidade" IS NULL OR "migracao_pendencias"."severidade" IN ('informativa', 'atencao', 'critica')),
	CONSTRAINT "migracao_pendencias_titulo_text" CHECK("migracao_pendencias"."titulo" IS NULL OR (typeof("migracao_pendencias"."titulo") = 'text' AND length(trim("migracao_pendencias"."titulo")) > 0)),
	CONSTRAINT "migracao_pendencias_titulo_length" CHECK("migracao_pendencias"."titulo" IS NULL OR length("migracao_pendencias"."titulo") <= 200),
	CONSTRAINT "migracao_pendencias_descricao_text" CHECK("migracao_pendencias"."descricao" IS NULL OR (typeof("migracao_pendencias"."descricao") = 'text' AND length(trim("migracao_pendencias"."descricao")) > 0)),
	CONSTRAINT "migracao_pendencias_arquivo_text" CHECK("migracao_pendencias"."arquivo" IS NULL OR (typeof("migracao_pendencias"."arquivo") = 'text' AND length(trim("migracao_pendencias"."arquivo")) > 0)),
	CONSTRAINT "migracao_pendencias_arquivo_length" CHECK("migracao_pendencias"."arquivo" IS NULL OR length("migracao_pendencias"."arquivo") <= 255),
	CONSTRAINT "migracao_pendencias_referencia_text" CHECK("migracao_pendencias"."referencia" IS NULL OR (typeof("migracao_pendencias"."referencia") = 'text' AND length(trim("migracao_pendencias"."referencia")) > 0)),
	CONSTRAINT "migracao_pendencias_referencia_length" CHECK("migracao_pendencias"."referencia" IS NULL OR length("migracao_pendencias"."referencia") <= 200),
	CONSTRAINT "migracao_pendencias_entidade_text" CHECK("migracao_pendencias"."entidade" IS NULL OR (typeof("migracao_pendencias"."entidade") = 'text' AND length(trim("migracao_pendencias"."entidade")) > 0)),
	CONSTRAINT "migracao_pendencias_entidade_length" CHECK("migracao_pendencias"."entidade" IS NULL OR length("migracao_pendencias"."entidade") <= 64),
	CONSTRAINT "migracao_pendencias_registro_codigo_text" CHECK("migracao_pendencias"."registro_codigo" IS NULL OR (typeof("migracao_pendencias"."registro_codigo") = 'text' AND length(trim("migracao_pendencias"."registro_codigo")) > 0)),
	CONSTRAINT "migracao_pendencias_registro_codigo_length" CHECK("migracao_pendencias"."registro_codigo" IS NULL OR length("migracao_pendencias"."registro_codigo") <= 32),
	CONSTRAINT "migracao_pendencias_acao_sugerida_text" CHECK("migracao_pendencias"."acao_sugerida" IS NULL OR (typeof("migracao_pendencias"."acao_sugerida") = 'text' AND length(trim("migracao_pendencias"."acao_sugerida")) > 0)),
	CONSTRAINT "migracao_pendencias_resolvida_em_text" CHECK("migracao_pendencias"."resolvida_em" IS NULL OR (typeof("migracao_pendencias"."resolvida_em") = 'text' AND length(trim("migracao_pendencias"."resolvida_em")) > 0)),
	CONSTRAINT "migracao_pendencias_resolvida_em_length" CHECK("migracao_pendencias"."resolvida_em" IS NULL OR length("migracao_pendencias"."resolvida_em") <= 24),
	CONSTRAINT "migracao_pendencias_resolvida_em_utc" CHECK("migracao_pendencias"."resolvida_em" IS NULL OR (length("migracao_pendencias"."resolvida_em")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."resolvida_em", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "migracao_pendencias"."resolvida_em", '+0 days') = "migracao_pendencias"."resolvida_em")),
	CONSTRAINT "migracao_pendencias_resolvida_por_text" CHECK("migracao_pendencias"."resolvida_por" IS NULL OR (typeof("migracao_pendencias"."resolvida_por") = 'text' AND length(trim("migracao_pendencias"."resolvida_por")) > 0)),
	CONSTRAINT "migracao_pendencias_resolvida_por_length" CHECK("migracao_pendencias"."resolvida_por" IS NULL OR length("migracao_pendencias"."resolvida_por") <= 36),
	CONSTRAINT "migracao_pendencias_resolvida_por_uuid" CHECK("migracao_pendencias"."resolvida_por" IS NULL OR (length("migracao_pendencias"."resolvida_por") = 36 AND substr("migracao_pendencias"."resolvida_por",9,1) = '-' AND substr("migracao_pendencias"."resolvida_por",14,1) = '-' AND substr("migracao_pendencias"."resolvida_por",19,1) = '-' AND substr("migracao_pendencias"."resolvida_por",24,1) = '-' AND length(replace("migracao_pendencias"."resolvida_por",'-','')) = 32 AND replace("migracao_pendencias"."resolvida_por",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "migracao_pendencias_resolucao_text" CHECK("migracao_pendencias"."resolucao" IS NULL OR (typeof("migracao_pendencias"."resolucao") = 'text' AND length(trim("migracao_pendencias"."resolucao")) > 0)),
	CONSTRAINT "migracao_pendencias_resolucao" CHECK(("migracao_pendencias"."resolvida_em" IS NULL)=("migracao_pendencias"."resolvida_por" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `migracao_pendencias_codigo_unique` ON `migracao_pendencias` (`codigo`);--> statement-breakpoint
CREATE INDEX `migracao_pendencias_lote_idx` ON `migracao_pendencias` (`lote`,`categoria`,`id`);--> statement-breakpoint
CREATE INDEX `migracao_pendencias_resolvida_por_idx` ON `migracao_pendencias` (`resolvida_por`);
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_context_insert" BEFORE INSERT ON "migracao_pendencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_author_insert" BEFORE INSERT ON "migracao_pendencias" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_audit_insert" AFTER INSERT ON "migracao_pendencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'migracao_pendencias',NEW."id",'insert',motivo,NULL,json_object('id',NEW."id",'created_at',NEW."created_at",'created_by',NEW."created_by",'updated_at',NEW."updated_at",'updated_by',NEW."updated_by",'codigo',NEW."codigo",'lote',NEW."lote",'categoria',NEW."categoria",'severidade',NEW."severidade",'titulo',NEW."titulo",'registro_codigo',NEW."registro_codigo",'resolvida_em',NEW."resolvida_em",'resolvida_por',NEW."resolvida_por") FROM __write_context WHERE id=1;
      UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','migracao_pendencias','id',NEW."id")) WHERE id=1;
      END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_context_update" BEFORE UPDATE ON "migracao_pendencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_identity" BEFORE UPDATE ON "migracao_pendencias" WHEN NEW."id" IS NOT OLD."id" OR NEW."created_at" IS NOT OLD."created_at" OR NEW."created_by" IS NOT OLD."created_by" OR NEW."codigo" IS NOT OLD."codigo" OR NEW."lote" IS NOT OLD."lote" BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_author_update" BEFORE UPDATE ON "migracao_pendencias" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_updated_at" BEFORE UPDATE ON "migracao_pendencias" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_resolvida_por_active" BEFORE UPDATE ON "migracao_pendencias" WHEN NEW."resolvida_por" IS NOT OLD."resolvida_por" AND NEW."resolvida_por" IS NOT NULL AND EXISTS(SELECT 1 FROM "usuarios" WHERE id=NEW."resolvida_por" AND ativo=0) BEGIN SELECT RAISE(ABORT, 'Novo vinculo exige cadastro ativo'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_audit_update" AFTER UPDATE ON "migracao_pendencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'migracao_pendencias',NEW."id",'update',motivo,json_object('id',OLD."id",'created_at',OLD."created_at",'created_by',OLD."created_by",'updated_at',OLD."updated_at",'updated_by',OLD."updated_by",'codigo',OLD."codigo",'lote',OLD."lote",'categoria',OLD."categoria",'severidade',OLD."severidade",'titulo',OLD."titulo",'registro_codigo',OLD."registro_codigo",'resolvida_em',OLD."resolvida_em",'resolvida_por',OLD."resolvida_por"),json_object('id',NEW."id",'created_at',NEW."created_at",'created_by',NEW."created_by",'updated_at',NEW."updated_at",'updated_by',NEW."updated_by",'codigo',NEW."codigo",'lote',NEW."lote",'categoria',NEW."categoria",'severidade',NEW."severidade",'titulo',NEW."titulo",'registro_codigo',NEW."registro_codigo",'resolvida_em',NEW."resolvida_em",'resolvida_por',NEW."resolvida_por") FROM __write_context WHERE id=1;
      END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_context_delete" BEFORE DELETE ON "migracao_pendencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "migracao_pendencias_audit_delete" AFTER DELETE ON "migracao_pendencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'migracao_pendencias',OLD."id",'delete',motivo,json_object('id',OLD."id",'created_at',OLD."created_at",'created_by',OLD."created_by",'updated_at',OLD."updated_at",'updated_by',OLD."updated_by",'codigo',OLD."codigo",'lote',OLD."lote",'categoria',OLD."categoria",'severidade',OLD."severidade",'titulo',OLD."titulo",'registro_codigo',OLD."registro_codigo",'resolvida_em',OLD."resolvida_em",'resolvida_por',OLD."resolvida_por"),NULL FROM __write_context WHERE id=1;
      END;