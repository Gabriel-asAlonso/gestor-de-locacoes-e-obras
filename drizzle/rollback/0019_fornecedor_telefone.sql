-- Reverte 0019 em bancos descartáveis vazios e restaura a auditoria anterior.
DROP TRIGGER fornecedores_audit_insert;
DROP TRIGGER fornecedores_audit_update;
DROP TRIGGER fornecedores_audit_delete;
ALTER TABLE fornecedores DROP COLUMN telefone;

CREATE TRIGGER fornecedores_audit_insert AFTER INSERT ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'ativo',NEW.ativo,'nome',NEW.nome)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','fornecedores','id',NEW.id)) WHERE id=1;
END;
CREATE TRIGGER fornecedores_audit_update AFTER UPDATE ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',NEW.id,'update',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'ativo',OLD.ativo,'nome',OLD.nome),
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'ativo',NEW.ativo,'nome',NEW.nome)
  FROM __write_context WHERE id=1;
END;

CREATE TRIGGER fornecedores_audit_delete AFTER DELETE ON fornecedores BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'fornecedores',OLD.id,'delete',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'ativo',OLD.ativo,'nome',OLD.nome),NULL
  FROM __write_context WHERE id=1;
END;
