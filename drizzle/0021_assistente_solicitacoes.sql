CREATE TABLE assistente_solicitacoes (
  id text PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) CHECK (typeof(id)='text' AND length(id)=36 AND substr(id,9,1)='-' AND substr(id,14,1)='-' AND substr(id,19,1)='-' AND substr(id,24,1)='-' AND replace(id,'-','') NOT GLOB '*[^0-9a-f]*'),
  created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (typeof(created_at)='text' AND length(created_at)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ',created_at,'+0 days')=created_at),
  created_by text NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (typeof(updated_at)='text' AND length(updated_at)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',updated_at,'+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ',updated_at,'+0 days')=updated_at),
  updated_by text NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  tela text NOT NULL CHECK (typeof(tela)='text' AND length(trim(tela))>0 AND tela IN ('Visão geral','Carteiras','Imóveis','Unidades','Locatários','Contratos','Cobranças','Contas a pagar','Fornecedores','Fluxo de caixa','Rateios','Obras','Nova obra','Detalhe da obra','Usuários e permissões','Logs e auditoria','Migrações','Relatórios e exportações')),
  pergunta text NOT NULL CHECK (typeof(pergunta)='text' AND length(trim(pergunta)) BETWEEN 1 AND 1200),
  resumo text CHECK (resumo IS NULL OR (typeof(resumo)='text' AND length(trim(resumo))>0 AND length(resumo)<=1200)),
  situacao text NOT NULL DEFAULT 'nova' CHECK (typeof(situacao)='text' AND length(trim(situacao))>0 AND situacao IN ('nova','em_andamento','resolvida')),
  lida_em text CHECK (lida_em IS NULL OR (typeof(lida_em)='text' AND length(trim(lida_em))>0 AND length(lida_em)<=24 AND length(lida_em)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',lida_em,'+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ',lida_em,'+0 days')=lida_em)),
  lida_por text REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  resolvida_em text CHECK (resolvida_em IS NULL OR (typeof(resolvida_em)='text' AND length(trim(resolvida_em))>0 AND length(resolvida_em)<=24 AND length(resolvida_em)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',resolvida_em,'+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ',resolvida_em,'+0 days')=resolvida_em)),
  resolvida_por text REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK ((lida_em IS NULL)=(lida_por IS NULL)),
  CHECK ((situacao='resolvida' AND resolvida_em IS NOT NULL AND resolvida_por IS NOT NULL) OR (situacao!='resolvida' AND resolvida_em IS NULL AND resolvida_por IS NULL)),
  CHECK (typeof(created_by)='text' AND length(trim(created_by))>0 AND length(created_by)<=36 AND length(created_by)=36 AND substr(created_by,9,1)='-' AND substr(created_by,14,1)='-' AND substr(created_by,19,1)='-' AND substr(created_by,24,1)='-' AND length(replace(created_by,'-',''))=32 AND replace(created_by,'-','') NOT GLOB '*[^0-9a-f]*'),
  CHECK (typeof(updated_by)='text' AND length(trim(updated_by))>0 AND length(updated_by)<=36 AND length(updated_by)=36 AND substr(updated_by,9,1)='-' AND substr(updated_by,14,1)='-' AND substr(updated_by,19,1)='-' AND substr(updated_by,24,1)='-' AND length(replace(updated_by,'-',''))=32 AND replace(updated_by,'-','') NOT GLOB '*[^0-9a-f]*'),
  CHECK (lida_por IS NULL OR (typeof(lida_por)='text' AND length(trim(lida_por))>0 AND length(lida_por)<=36 AND length(lida_por)=36 AND substr(lida_por,9,1)='-' AND substr(lida_por,14,1)='-' AND substr(lida_por,19,1)='-' AND substr(lida_por,24,1)='-' AND length(replace(lida_por,'-',''))=32 AND replace(lida_por,'-','') NOT GLOB '*[^0-9a-f]*')),
  CHECK (resolvida_por IS NULL OR (typeof(resolvida_por)='text' AND length(trim(resolvida_por))>0 AND length(resolvida_por)<=36 AND length(resolvida_por)=36 AND substr(resolvida_por,9,1)='-' AND substr(resolvida_por,14,1)='-' AND substr(resolvida_por,19,1)='-' AND substr(resolvida_por,24,1)='-' AND length(replace(resolvida_por,'-',''))=32 AND replace(resolvida_por,'-','') NOT GLOB '*[^0-9a-f]*'))
);
--> statement-breakpoint
CREATE INDEX assistente_solicitacoes_status_idx ON assistente_solicitacoes(situacao,lida_em,created_at);
--> statement-breakpoint
CREATE INDEX assistente_solicitacoes_criador_idx ON assistente_solicitacoes(created_by,created_at);
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_context_insert BEFORE INSERT ON assistente_solicitacoes
WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_author_insert BEFORE INSERT ON assistente_solicitacoes
WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
  OR NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_audit_insert AFTER INSERT ON assistente_solicitacoes BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'assistente_solicitacoes',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'tela',NEW.tela,'situacao',NEW.situacao)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','assistente_solicitacoes','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_context_update BEFORE UPDATE ON assistente_solicitacoes
WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_identity BEFORE UPDATE ON assistente_solicitacoes
WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR NEW.tela IS NOT OLD.tela OR NEW.pergunta IS NOT OLD.pergunta OR NEW.resumo IS NOT OLD.resumo
BEGIN SELECT RAISE(ABORT,'Identidade, origem e conteúdo da solicitação são imutáveis'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_status_transition BEFORE UPDATE ON assistente_solicitacoes
WHEN NEW.situacao IS NOT OLD.situacao AND NOT (
  (OLD.situacao='nova' AND NEW.situacao IN ('em_andamento','resolvida'))
  OR (OLD.situacao='em_andamento' AND NEW.situacao='resolvida')
)
BEGIN SELECT RAISE(ABORT,'A situação da solicitação não pode voltar para uma etapa anterior'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_author_update BEFORE UPDATE ON assistente_solicitacoes
WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_updated_at BEFORE UPDATE ON assistente_solicitacoes
WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_audit_update AFTER UPDATE ON assistente_solicitacoes BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'assistente_solicitacoes',NEW.id,'update',motivo,
    json_object('id',OLD.id,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'situacao',OLD.situacao,'lida_em',OLD.lida_em,'lida_por',OLD.lida_por,'resolvida_em',OLD.resolvida_em,'resolvida_por',OLD.resolvida_por),
    json_object('id',NEW.id,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'situacao',NEW.situacao,'lida_em',NEW.lida_em,'lida_por',NEW.lida_por,'resolvida_em',NEW.resolvida_em,'resolvida_por',NEW.resolvida_por)
  FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER assistente_solicitacoes_no_delete BEFORE DELETE ON assistente_solicitacoes
BEGIN SELECT RAISE(ABORT,'Solicitações de ajuda não podem ser excluídas'); END;
