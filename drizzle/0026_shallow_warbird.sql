ALTER TABLE assistente_solicitacoes ADD COLUMN resposta TEXT(4000)
  CONSTRAINT assistente_solicitacoes_resposta_text CHECK(resposta IS NULL OR (typeof(resposta)='text' AND length(trim(resposta))>0))
  CONSTRAINT assistente_solicitacoes_resposta_length CHECK(resposta IS NULL OR length(resposta)<=4000);
--> statement-breakpoint
DROP TRIGGER assistente_solicitacoes_audit_insert;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_audit_insert AFTER INSERT ON assistente_solicitacoes BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'assistente_solicitacoes',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'tela',NEW.tela,'situacao',NEW.situacao,'resposta',NEW.resposta)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','assistente_solicitacoes','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
DROP TRIGGER assistente_solicitacoes_audit_update;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_audit_update AFTER UPDATE ON assistente_solicitacoes BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'assistente_solicitacoes',NEW.id,'update',motivo,
    json_object('id',OLD.id,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'situacao',OLD.situacao,'lida_em',OLD.lida_em,'lida_por',OLD.lida_por,'resolvida_em',OLD.resolvida_em,'resolvida_por',OLD.resolvida_por,'resposta',OLD.resposta),
    json_object('id',NEW.id,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'situacao',NEW.situacao,'lida_em',NEW.lida_em,'lida_por',NEW.lida_por,'resolvida_em',NEW.resolvida_em,'resolvida_por',NEW.resolvida_por,'resposta',NEW.resposta)
  FROM __write_context WHERE id=1;
END;
