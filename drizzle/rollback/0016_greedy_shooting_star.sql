PRAGMA foreign_keys=OFF;--> statement-breakpoint
DROP TRIGGER "documento_vinculos_context_insert";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_author_insert";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_audit_insert";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_context_update";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_immutable";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_audit_update";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_context_delete";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_preserve";--> statement-breakpoint
DROP TRIGGER "documento_vinculos_audit_delete";--> statement-breakpoint
ALTER TABLE "documento_vinculos" RENAME TO "__rollback_documento_vinculos";--> statement-breakpoint
CREATE TABLE "documento_vinculos" (
  "id" text(36) PRIMARY KEY NOT NULL, "created_at" text(24) NOT NULL, "created_by" text(36), "documento_id" text(36) NOT NULL,
  "despesa_id" text(36), "pagamento_despesa_id" text(36), "diario_id" text(36),
  FOREIGN KEY ("created_by") REFERENCES "usuarios"("id") ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY ("documento_id") REFERENCES "documentos"("id") ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY ("despesa_id") REFERENCES "despesas"("id") ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY ("pagamento_despesa_id") REFERENCES "pagamentos_despesa"("id") ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY ("diario_id") REFERENCES "obra_diario"("id") ON UPDATE restrict ON DELETE restrict,
  CONSTRAINT "documento_vinculos_alvo" CHECK(("despesa_id" IS NOT NULL)+("pagamento_despesa_id" IS NOT NULL)+("diario_id" IS NOT NULL)=1)
);--> statement-breakpoint
INSERT INTO "documento_vinculos"("id","created_at","created_by","documento_id","despesa_id","pagamento_despesa_id","diario_id") SELECT "id","created_at","created_by","documento_id","despesa_id","pagamento_despesa_id","diario_id" FROM "__rollback_documento_vinculos";--> statement-breakpoint
DROP TABLE "__rollback_documento_vinculos";--> statement-breakpoint
CREATE UNIQUE INDEX "documento_despesa_uq" ON "documento_vinculos" ("documento_id","despesa_id");--> statement-breakpoint
CREATE UNIQUE INDEX "documento_pagamento_uq" ON "documento_vinculos" ("documento_id","pagamento_despesa_id");--> statement-breakpoint
CREATE UNIQUE INDEX "documento_diario_uq" ON "documento_vinculos" ("documento_id","diario_id");--> statement-breakpoint
CREATE INDEX "documentos_por_despesa_idx" ON "documento_vinculos" ("despesa_id","documento_id") WHERE "despesa_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "documentos_por_pagamento_idx" ON "documento_vinculos" ("pagamento_despesa_id","documento_id") WHERE "pagamento_despesa_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "documentos_por_diario_idx" ON "documento_vinculos" ("diario_id","documento_id") WHERE "diario_id" IS NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_insert" BEFORE INSERT ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_author_insert" BEFORE INSERT ON "documento_vinculos" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_insert" AFTER INSERT ON "documento_vinculos" BEGIN INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois) SELECT ator_usuario_id,contexto_ator,'documento_vinculos',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'documento_id',NEW.documento_id,'despesa_id',NEW.despesa_id,'pagamento_despesa_id',NEW.pagamento_despesa_id,'diario_id',NEW.diario_id) FROM __write_context WHERE id=1; UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','documento_vinculos','id',NEW.id)) WHERE id=1; END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_update" BEFORE UPDATE ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_immutable" BEFORE UPDATE ON "documento_vinculos" BEGIN SELECT RAISE(ABORT, 'Registro imutavel; use estorno ou nova versao'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_update" AFTER UPDATE ON "documento_vinculos" BEGIN SELECT 1; END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_context_delete" BEFORE DELETE ON "documento_vinculos" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_preserve" BEFORE DELETE ON "documento_vinculos" BEGIN SELECT RAISE(ABORT, 'Exclusao fisica vedada; preserve historico'); END;--> statement-breakpoint
CREATE TRIGGER "documento_vinculos_audit_delete" AFTER DELETE ON "documento_vinculos" BEGIN SELECT 1; END;
