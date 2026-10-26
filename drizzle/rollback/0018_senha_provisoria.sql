-- Reverte 0018: remove o indicador de senha provisoria e restaura a auditoria de 0017.
DROP TRIGGER usuarios_audit_insert;
DROP TRIGGER usuarios_audit_update;
DROP TRIGGER usuarios_audit_delete;
ALTER TABLE usuarios DROP COLUMN troca_senha_obrigatoria;
CREATE TRIGGER usuarios_audit_insert AFTER INSERT ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'nome',NEW.nome,'email',NEW.email,'perfil_codigo',NEW.perfil_codigo,'papel_codigo',NEW.papel_codigo,'autorizacao_versao',NEW.autorizacao_versao,'status',NEW.status,'ativo',NEW.ativo)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','usuarios','id',NEW.id)) WHERE id=1;
END;
CREATE TRIGGER usuarios_audit_update AFTER UPDATE ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',NEW.id,'update',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'nome',OLD.nome,'email',OLD.email,'perfil_codigo',OLD.perfil_codigo,'papel_codigo',OLD.papel_codigo,'autorizacao_versao',OLD.autorizacao_versao,'status',OLD.status,'ativo',OLD.ativo),
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'nome',NEW.nome,'email',NEW.email,'perfil_codigo',NEW.perfil_codigo,'papel_codigo',NEW.papel_codigo,'autorizacao_versao',NEW.autorizacao_versao,'status',NEW.status,'ativo',NEW.ativo)
  FROM __write_context WHERE id=1;
END;
CREATE TRIGGER usuarios_audit_delete AFTER DELETE ON usuarios BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'usuarios',OLD.id,'delete',motivo,
    json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'nome',OLD.nome,'email',OLD.email,'perfil_codigo',OLD.perfil_codigo,'papel_codigo',OLD.papel_codigo,'autorizacao_versao',OLD.autorizacao_versao,'status',OLD.status,'ativo',OLD.ativo),NULL
  FROM __write_context WHERE id=1;
END;
