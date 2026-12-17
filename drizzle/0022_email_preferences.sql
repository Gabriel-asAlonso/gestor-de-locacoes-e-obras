CREATE TABLE `email_preferencias` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`usuario_id` text(36) NOT NULL,
	`preferencias` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "email_preferencias_id_text" CHECK("email_preferencias"."id" IS NULL OR (typeof("email_preferencias"."id") = 'text' AND length(trim("email_preferencias"."id")) > 0)),
	CONSTRAINT "email_preferencias_id_length" CHECK("email_preferencias"."id" IS NULL OR length("email_preferencias"."id") <= 36),
	CONSTRAINT "email_preferencias_id_uuid" CHECK("email_preferencias"."id" IS NULL OR (length("email_preferencias"."id") = 36 AND substr("email_preferencias"."id",9,1) = '-' AND substr("email_preferencias"."id",14,1) = '-' AND substr("email_preferencias"."id",19,1) = '-' AND substr("email_preferencias"."id",24,1) = '-' AND length(replace("email_preferencias"."id",'-','')) = 32 AND replace("email_preferencias"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "email_preferencias_created_at_text" CHECK("email_preferencias"."created_at" IS NULL OR (typeof("email_preferencias"."created_at") = 'text' AND length(trim("email_preferencias"."created_at")) > 0)),
	CONSTRAINT "email_preferencias_created_at_length" CHECK("email_preferencias"."created_at" IS NULL OR length("email_preferencias"."created_at") <= 24),
	CONSTRAINT "email_preferencias_created_at_utc" CHECK("email_preferencias"."created_at" IS NULL OR (length("email_preferencias"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "email_preferencias"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "email_preferencias"."created_at", '+0 days') = "email_preferencias"."created_at")),
	CONSTRAINT "email_preferencias_created_by_text" CHECK("email_preferencias"."created_by" IS NULL OR (typeof("email_preferencias"."created_by") = 'text' AND length(trim("email_preferencias"."created_by")) > 0)),
	CONSTRAINT "email_preferencias_created_by_length" CHECK("email_preferencias"."created_by" IS NULL OR length("email_preferencias"."created_by") <= 36),
	CONSTRAINT "email_preferencias_created_by_uuid" CHECK("email_preferencias"."created_by" IS NULL OR (length("email_preferencias"."created_by") = 36 AND substr("email_preferencias"."created_by",9,1) = '-' AND substr("email_preferencias"."created_by",14,1) = '-' AND substr("email_preferencias"."created_by",19,1) = '-' AND substr("email_preferencias"."created_by",24,1) = '-' AND length(replace("email_preferencias"."created_by",'-','')) = 32 AND replace("email_preferencias"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "email_preferencias_updated_at_text" CHECK("email_preferencias"."updated_at" IS NULL OR (typeof("email_preferencias"."updated_at") = 'text' AND length(trim("email_preferencias"."updated_at")) > 0)),
	CONSTRAINT "email_preferencias_updated_at_length" CHECK("email_preferencias"."updated_at" IS NULL OR length("email_preferencias"."updated_at") <= 24),
	CONSTRAINT "email_preferencias_updated_at_utc" CHECK("email_preferencias"."updated_at" IS NULL OR (length("email_preferencias"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "email_preferencias"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "email_preferencias"."updated_at", '+0 days') = "email_preferencias"."updated_at")),
	CONSTRAINT "email_preferencias_updated_by_text" CHECK("email_preferencias"."updated_by" IS NULL OR (typeof("email_preferencias"."updated_by") = 'text' AND length(trim("email_preferencias"."updated_by")) > 0)),
	CONSTRAINT "email_preferencias_updated_by_length" CHECK("email_preferencias"."updated_by" IS NULL OR length("email_preferencias"."updated_by") <= 36),
	CONSTRAINT "email_preferencias_updated_by_uuid" CHECK("email_preferencias"."updated_by" IS NULL OR (length("email_preferencias"."updated_by") = 36 AND substr("email_preferencias"."updated_by",9,1) = '-' AND substr("email_preferencias"."updated_by",14,1) = '-' AND substr("email_preferencias"."updated_by",19,1) = '-' AND substr("email_preferencias"."updated_by",24,1) = '-' AND length(replace("email_preferencias"."updated_by",'-','')) = 32 AND replace("email_preferencias"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "email_preferencias_usuario_id_text" CHECK("email_preferencias"."usuario_id" IS NULL OR (typeof("email_preferencias"."usuario_id") = 'text' AND length(trim("email_preferencias"."usuario_id")) > 0)),
	CONSTRAINT "email_preferencias_usuario_id_length" CHECK("email_preferencias"."usuario_id" IS NULL OR length("email_preferencias"."usuario_id") <= 36),
	CONSTRAINT "email_preferencias_usuario_id_uuid" CHECK("email_preferencias"."usuario_id" IS NULL OR (length("email_preferencias"."usuario_id") = 36 AND substr("email_preferencias"."usuario_id",9,1) = '-' AND substr("email_preferencias"."usuario_id",14,1) = '-' AND substr("email_preferencias"."usuario_id",19,1) = '-' AND substr("email_preferencias"."usuario_id",24,1) = '-' AND length(replace("email_preferencias"."usuario_id",'-','')) = 32 AND replace("email_preferencias"."usuario_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "email_preferencias_preferencias_json" CHECK("email_preferencias"."preferencias" IS NULL OR (json_valid("email_preferencias"."preferencias") AND json_type("email_preferencias"."preferencias") = 'object'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_preferencias_usuario_uq` ON `email_preferencias` (`usuario_id`);
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_context_insert" BEFORE INSERT ON "email_preferencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_author_insert" BEFORE INSERT ON "email_preferencias" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_audit_insert" AFTER INSERT ON "email_preferencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'email_preferencias',NEW."id",'insert',motivo,NULL,json_object('id',NEW.id,'usuario_id',NEW.usuario_id,'preferencias',json(NEW.preferencias)) FROM __write_context WHERE id=1;
      UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','email_preferencias','id',NEW."id")) WHERE id=1;
      END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_context_update" BEFORE UPDATE ON "email_preferencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_identity" BEFORE UPDATE ON "email_preferencias" WHEN NEW."id" IS NOT OLD."id" OR NEW."created_at" IS NOT OLD."created_at" OR NEW."created_by" IS NOT OLD."created_by" BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_author_update" BEFORE UPDATE ON "email_preferencias" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_updated_at" BEFORE UPDATE ON "email_preferencias" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_audit_update" AFTER UPDATE ON "email_preferencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'email_preferencias',NEW."id",'update',motivo,json_object('id',OLD.id,'usuario_id',OLD.usuario_id,'preferencias',json(OLD.preferencias)),json_object('id',NEW.id,'usuario_id',NEW.usuario_id,'preferencias',json(NEW.preferencias)) FROM __write_context WHERE id=1;
      
      END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_context_delete" BEFORE DELETE ON "email_preferencias" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "email_preferencias_audit_delete" AFTER DELETE ON "email_preferencias" BEGIN
      INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
      SELECT ator_usuario_id,contexto_ator,'email_preferencias',OLD."id",'delete',motivo,json_object('id',OLD.id,'usuario_id',OLD.usuario_id,'preferencias',json(OLD.preferencias)),NULL FROM __write_context WHERE id=1;
      
      END;
--> statement-breakpoint
