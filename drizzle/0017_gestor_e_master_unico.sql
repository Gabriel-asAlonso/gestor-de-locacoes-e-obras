-- Nível Gestor e conta Master única.
-- SQLite não altera CHECK de coluna; a coluna papel_codigo é recriada com o novo
-- domínio sem reconstruir `usuarios` (referenciada por quase todas as tabelas).
-- As triggers que citam a coluna ou bloqueiam UPDATE sem contexto saem durante a
-- cópia e voltam idênticas, preservando updated_at/updated_by de cada conta.
DROP TRIGGER usuarios_audit_insert;
--> statement-breakpoint
DROP TRIGGER usuarios_audit_update;
--> statement-breakpoint
DROP TRIGGER usuarios_audit_delete;
--> statement-breakpoint
DROP TRIGGER usuarios_context_update;
--> statement-breakpoint
DROP TRIGGER usuarios_author_update;
--> statement-breakpoint
DROP TRIGGER usuarios_updated_at;
--> statement-breakpoint
ALTER TABLE usuarios ADD COLUMN papel_codigo_novo TEXT NOT NULL DEFAULT 'usuario'
  CONSTRAINT "usuarios_papel_codigo_text" CHECK(typeof(papel_codigo_novo)='text' AND length(trim(papel_codigo_novo))>0)
  CONSTRAINT "usuarios_papel_codigo_domain" CHECK(papel_codigo_novo IN ('master','gestor','usuario'));
--> statement-breakpoint
UPDATE usuarios SET papel_codigo_novo=papel_codigo;
--> statement-breakpoint
ALTER TABLE usuarios DROP COLUMN papel_codigo;
--> statement-breakpoint
ALTER TABLE usuarios RENAME COLUMN papel_codigo_novo TO papel_codigo;
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_master_unico` ON `usuarios` (`papel_codigo`) WHERE "usuarios"."papel_codigo" = 'master';
--> statement-breakpoint
CREATE TRIGGER "usuarios_context_update" BEFORE UPDATE ON "usuarios" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "usuarios_author_update" BEFORE UPDATE ON "usuarios" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "usuarios_updated_at" BEFORE UPDATE ON "usuarios" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER usuarios_audit_insert AFTER INSERT ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'nome',NEW.nome,'email',NEW.email,'perfil_codigo',NEW.perfil_codigo,'papel_codigo',NEW.papel_codigo,'autorizacao_versao',NEW.autorizacao_versao,'status',NEW.status,'ativo',NEW.ativo)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','usuarios','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER usuarios_audit_update AFTER UPDATE ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',NEW.id,'update',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'nome',OLD.nome,'email',OLD.email,'perfil_codigo',OLD.perfil_codigo,'papel_codigo',OLD.papel_codigo,'autorizacao_versao',OLD.autorizacao_versao,'status',OLD.status,'ativo',OLD.ativo),
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'nome',NEW.nome,'email',NEW.email,'perfil_codigo',NEW.perfil_codigo,'papel_codigo',NEW.papel_codigo,'autorizacao_versao',NEW.autorizacao_versao,'status',NEW.status,'ativo',NEW.ativo)
  FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER usuarios_audit_delete AFTER DELETE ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',OLD.id,'delete',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'nome',OLD.nome,'email',OLD.email,'perfil_codigo',OLD.perfil_codigo,'papel_codigo',OLD.papel_codigo,'autorizacao_versao',OLD.autorizacao_versao,'status',OLD.status,'ativo',OLD.ativo),NULL
  FROM __write_context WHERE id=1;
END;
