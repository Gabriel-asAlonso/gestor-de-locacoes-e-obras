ALTER TABLE fornecedores ADD COLUMN telefone TEXT(32)
  CONSTRAINT fornecedores_telefone_text CHECK(telefone IS NULL OR (typeof(telefone)='text' AND length(trim(telefone))>0))
  CONSTRAINT fornecedores_telefone_length CHECK(telefone IS NULL OR length(telefone)<=32);
--> statement-breakpoint
DROP TRIGGER fornecedores_audit_insert;
--> statement-breakpoint
DROP TRIGGER fornecedores_audit_update;
--> statement-breakpoint
DROP TRIGGER fornecedores_audit_delete;
--> statement-breakpoint
CREATE TRIGGER fornecedores_audit_insert AFTER INSERT ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'ativo',NEW.ativo,'nome',NEW.nome,'telefone',NEW.telefone)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','fornecedores','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER fornecedores_audit_update AFTER UPDATE ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',NEW.id,'update',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'ativo',OLD.ativo,'nome',OLD.nome,'telefone',OLD.telefone),
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'ativo',NEW.ativo,'nome',NEW.nome,'telefone',NEW.telefone)
  FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER fornecedores_audit_delete AFTER DELETE ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',OLD.id,'delete',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'ativo',OLD.ativo,'nome',OLD.nome,'telefone',OLD.telefone),NULL
  FROM __write_context WHERE id=1;
END;
