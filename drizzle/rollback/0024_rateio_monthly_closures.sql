DROP TABLE cobranca_item_unidades;
DROP TABLE rateio_fechamento_versoes;
DROP INDEX IF EXISTS contrato_unidades_inverso_idx;
DROP TABLE contrato_unidades;
CREATE TABLE contrato_unidades (
  created_at text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  created_by text(36),
  contrato_id text(36) NOT NULL,
  unidade_id text(36) NOT NULL,
  PRIMARY KEY(contrato_id, unidade_id),
  FOREIGN KEY (created_by) REFERENCES usuarios(id) ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY (contrato_id) REFERENCES contratos(id) ON UPDATE restrict ON DELETE restrict,
  FOREIGN KEY (unidade_id) REFERENCES unidades(id) ON UPDATE restrict ON DELETE restrict,
  CONSTRAINT contrato_unidades_created_at_text CHECK(created_at IS NULL OR (typeof(created_at)='text' AND length(trim(created_at))>0)),
  CONSTRAINT contrato_unidades_created_at_length CHECK(created_at IS NULL OR length(created_at)<=24),
  CONSTRAINT contrato_unidades_created_at_utc CHECK(created_at IS NULL OR (length(created_at)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+0 days')=created_at)),
  CONSTRAINT contrato_unidades_created_by_text CHECK(created_by IS NULL OR (typeof(created_by)='text' AND length(trim(created_by))>0)),
  CONSTRAINT contrato_unidades_created_by_length CHECK(created_by IS NULL OR length(created_by)<=36),
  CONSTRAINT contrato_unidades_created_by_uuid CHECK(created_by IS NULL OR (length(created_by)=36 AND substr(created_by,9,1)='-' AND substr(created_by,14,1)='-' AND substr(created_by,19,1)='-' AND substr(created_by,24,1)='-' AND length(replace(created_by,'-',''))=32 AND replace(created_by,'-','') NOT GLOB '*[^0-9a-f]*')),
  CONSTRAINT contrato_unidades_contrato_id_text CHECK(contrato_id IS NULL OR (typeof(contrato_id)='text' AND length(trim(contrato_id))>0)),
  CONSTRAINT contrato_unidades_contrato_id_length CHECK(contrato_id IS NULL OR length(contrato_id)<=36),
  CONSTRAINT contrato_unidades_contrato_id_uuid CHECK(contrato_id IS NULL OR (length(contrato_id)=36 AND substr(contrato_id,9,1)='-' AND substr(contrato_id,14,1)='-' AND substr(contrato_id,19,1)='-' AND substr(contrato_id,24,1)='-' AND length(replace(contrato_id,'-',''))=32 AND replace(contrato_id,'-','') NOT GLOB '*[^0-9a-f]*')),
  CONSTRAINT contrato_unidades_unidade_id_text CHECK(unidade_id IS NULL OR (typeof(unidade_id)='text' AND length(trim(unidade_id))>0)),
  CONSTRAINT contrato_unidades_unidade_id_length CHECK(unidade_id IS NULL OR length(unidade_id)<=36),
  CONSTRAINT contrato_unidades_unidade_id_uuid CHECK(unidade_id IS NULL OR (length(unidade_id)=36 AND substr(unidade_id,9,1)='-' AND substr(unidade_id,14,1)='-' AND substr(unidade_id,19,1)='-' AND substr(unidade_id,24,1)='-' AND length(replace(unidade_id,'-',''))=32 AND replace(unidade_id,'-','') NOT GLOB '*[^0-9a-f]*'))
);
CREATE INDEX contrato_unidades_inverso_idx ON contrato_unidades(unidade_id, contrato_id);
CREATE TRIGGER contrato_unidades_context_insert BEFORE INSERT ON contrato_unidades WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
CREATE TRIGGER contrato_unidades_author_insert BEFORE INSERT ON contrato_unidades WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT,'Autoria deve corresponder ao contexto da transacao'); END;
CREATE TRIGGER contrato_unidades_audit_insert AFTER INSERT ON contrato_unidades BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id),'insert',motivo,NULL,json_object('created_at',NEW.created_at,'created_by',NEW.created_by,'contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','contrato_unidades','id',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id))) WHERE id=1;
END;
CREATE TRIGGER contrato_unidades_context_update BEFORE UPDATE ON contrato_unidades WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
CREATE TRIGGER contrato_unidades_identity BEFORE UPDATE ON contrato_unidades WHEN NEW.contrato_id IS NOT OLD.contrato_id OR NEW.unidade_id IS NOT OLD.unidade_id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT,'Identidade e autoria de criacao imutaveis'); END;
CREATE TRIGGER contrato_unidades_audit_update AFTER UPDATE ON contrato_unidades BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id),'update',motivo,json_object('created_at',OLD.created_at,'created_by',OLD.created_by,'contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id),json_object('created_at',NEW.created_at,'created_by',NEW.created_by,'contrato_id',NEW.contrato_id,'unidade_id',NEW.unidade_id) FROM __write_context WHERE id=1;
END;
CREATE TRIGGER contrato_unidades_context_delete BEFORE DELETE ON contrato_unidades WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
CREATE TRIGGER contrato_unidades_audit_delete AFTER DELETE ON contrato_unidades BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,chave_composta,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'contrato_unidades',json_object('contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id),'delete',motivo,json_object('created_at',OLD.created_at,'created_by',OLD.created_by,'contrato_id',OLD.contrato_id,'unidade_id',OLD.unidade_id),NULL FROM __write_context WHERE id=1;
END;
CREATE TRIGGER contrato_unidades_unidade_id_active_insert BEFORE INSERT ON contrato_unidades WHEN NEW.unidade_id IS NOT NULL AND EXISTS(SELECT 1 FROM unidades WHERE id=NEW.unidade_id AND ativo=0) BEGIN SELECT RAISE(ABORT,'Novo vinculo exige cadastro ativo'); END;
CREATE TRIGGER contrato_unidades_unidade_id_active_update BEFORE UPDATE ON contrato_unidades WHEN NEW.unidade_id IS NOT OLD.unidade_id AND NEW.unidade_id IS NOT NULL AND EXISTS(SELECT 1 FROM unidades WHERE id=NEW.unidade_id AND ativo=0) BEGIN SELECT RAISE(ABORT,'Novo vinculo exige cadastro ativo'); END;
CREATE TRIGGER contrato_unidades_rascunho_INSERT BEFORE INSERT ON contrato_unidades WHEN EXISTS(SELECT 1 FROM contratos WHERE id=NEW.contrato_id AND estado!='rascunho') BEGIN SELECT RAISE(ABORT,'Unidades de contrato emitido imutaveis'); END;
CREATE TRIGGER contrato_unidades_rascunho_UPDATE BEFORE UPDATE ON contrato_unidades WHEN EXISTS(SELECT 1 FROM contratos WHERE id=NEW.contrato_id AND estado!='rascunho') BEGIN SELECT RAISE(ABORT,'Unidades de contrato emitido imutaveis'); END;
CREATE TRIGGER contrato_unidades_rascunho_DELETE BEFORE DELETE ON contrato_unidades WHEN EXISTS(SELECT 1 FROM contratos WHERE id=OLD.contrato_id AND estado!='rascunho') BEGIN SELECT RAISE(ABORT,'Unidades de contrato emitido imutaveis'); END;
