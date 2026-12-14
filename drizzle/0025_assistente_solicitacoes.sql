CREATE TABLE `assistente_solicitacoes` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36) NOT NULL,
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36) NOT NULL,
	`tela` text NOT NULL,
	`pergunta` text(1200) NOT NULL,
	`resumo` text(1200),
	`situacao` text DEFAULT 'nova' NOT NULL,
	`lida_em` text(24),
	`lida_por` text(36),
	`resolvida_em` text(24),
	`resolvida_por` text(36),
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`lida_por`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`resolvida_por`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "assistente_solicitacoes_id_text" CHECK("assistente_solicitacoes"."id" IS NULL OR (typeof("assistente_solicitacoes"."id") = 'text' AND length(trim("assistente_solicitacoes"."id")) > 0)),
	CONSTRAINT "assistente_solicitacoes_id_length" CHECK("assistente_solicitacoes"."id" IS NULL OR length("assistente_solicitacoes"."id") <= 36),
	CONSTRAINT "assistente_solicitacoes_id_uuid" CHECK("assistente_solicitacoes"."id" IS NULL OR (length("assistente_solicitacoes"."id") = 36 AND substr("assistente_solicitacoes"."id",9,1) = '-' AND substr("assistente_solicitacoes"."id",14,1) = '-' AND substr("assistente_solicitacoes"."id",19,1) = '-' AND substr("assistente_solicitacoes"."id",24,1) = '-' AND length(replace("assistente_solicitacoes"."id",'-','')) = 32 AND replace("assistente_solicitacoes"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "assistente_solicitacoes_created_at_text" CHECK("assistente_solicitacoes"."created_at" IS NULL OR (typeof("assistente_solicitacoes"."created_at") = 'text' AND length(trim("assistente_solicitacoes"."created_at")) > 0)),
	CONSTRAINT "assistente_solicitacoes_created_at_length" CHECK("assistente_solicitacoes"."created_at" IS NULL OR length("assistente_solicitacoes"."created_at") <= 24),
	CONSTRAINT "assistente_solicitacoes_created_at_utc" CHECK("assistente_solicitacoes"."created_at" IS NULL OR (length("assistente_solicitacoes"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."created_at", '+0 days') = "assistente_solicitacoes"."created_at")),
	CONSTRAINT "assistente_solicitacoes_created_by_text" CHECK("assistente_solicitacoes"."created_by" IS NULL OR (typeof("assistente_solicitacoes"."created_by") = 'text' AND length(trim("assistente_solicitacoes"."created_by")) > 0)),
	CONSTRAINT "assistente_solicitacoes_created_by_length" CHECK("assistente_solicitacoes"."created_by" IS NULL OR length("assistente_solicitacoes"."created_by") <= 36),
	CONSTRAINT "assistente_solicitacoes_created_by_uuid" CHECK("assistente_solicitacoes"."created_by" IS NULL OR (length("assistente_solicitacoes"."created_by") = 36 AND substr("assistente_solicitacoes"."created_by",9,1) = '-' AND substr("assistente_solicitacoes"."created_by",14,1) = '-' AND substr("assistente_solicitacoes"."created_by",19,1) = '-' AND substr("assistente_solicitacoes"."created_by",24,1) = '-' AND length(replace("assistente_solicitacoes"."created_by",'-','')) = 32 AND replace("assistente_solicitacoes"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "assistente_solicitacoes_updated_at_text" CHECK("assistente_solicitacoes"."updated_at" IS NULL OR (typeof("assistente_solicitacoes"."updated_at") = 'text' AND length(trim("assistente_solicitacoes"."updated_at")) > 0)),
	CONSTRAINT "assistente_solicitacoes_updated_at_length" CHECK("assistente_solicitacoes"."updated_at" IS NULL OR length("assistente_solicitacoes"."updated_at") <= 24),
	CONSTRAINT "assistente_solicitacoes_updated_at_utc" CHECK("assistente_solicitacoes"."updated_at" IS NULL OR (length("assistente_solicitacoes"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."updated_at", '+0 days') = "assistente_solicitacoes"."updated_at")),
	CONSTRAINT "assistente_solicitacoes_updated_by_text" CHECK("assistente_solicitacoes"."updated_by" IS NULL OR (typeof("assistente_solicitacoes"."updated_by") = 'text' AND length(trim("assistente_solicitacoes"."updated_by")) > 0)),
	CONSTRAINT "assistente_solicitacoes_updated_by_length" CHECK("assistente_solicitacoes"."updated_by" IS NULL OR length("assistente_solicitacoes"."updated_by") <= 36),
	CONSTRAINT "assistente_solicitacoes_updated_by_uuid" CHECK("assistente_solicitacoes"."updated_by" IS NULL OR (length("assistente_solicitacoes"."updated_by") = 36 AND substr("assistente_solicitacoes"."updated_by",9,1) = '-' AND substr("assistente_solicitacoes"."updated_by",14,1) = '-' AND substr("assistente_solicitacoes"."updated_by",19,1) = '-' AND substr("assistente_solicitacoes"."updated_by",24,1) = '-' AND length(replace("assistente_solicitacoes"."updated_by",'-','')) = 32 AND replace("assistente_solicitacoes"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "assistente_solicitacoes_tela_text" CHECK("assistente_solicitacoes"."tela" IS NULL OR (typeof("assistente_solicitacoes"."tela") = 'text' AND length(trim("assistente_solicitacoes"."tela")) > 0)),
	CONSTRAINT "assistente_solicitacoes_tela_domain" CHECK("assistente_solicitacoes"."tela" IS NULL OR "assistente_solicitacoes"."tela" IN ('Visão geral', 'Carteiras', 'Imóveis', 'Unidades', 'Locatários', 'Contratos', 'Cobranças', 'Contas a pagar', 'Fornecedores', 'Fluxo de caixa', 'Rateios', 'Obras', 'Nova obra', 'Detalhe da obra', 'Usuários e permissões', 'Logs e auditoria', 'Migrações', 'Relatórios e exportações')),
	CONSTRAINT "assistente_solicitacoes_pergunta_text" CHECK("assistente_solicitacoes"."pergunta" IS NULL OR (typeof("assistente_solicitacoes"."pergunta") = 'text' AND length(trim("assistente_solicitacoes"."pergunta")) > 0)),
	CONSTRAINT "assistente_solicitacoes_pergunta_length" CHECK("assistente_solicitacoes"."pergunta" IS NULL OR length("assistente_solicitacoes"."pergunta") <= 1200),
	CONSTRAINT "assistente_solicitacoes_resumo_text" CHECK("assistente_solicitacoes"."resumo" IS NULL OR (typeof("assistente_solicitacoes"."resumo") = 'text' AND length(trim("assistente_solicitacoes"."resumo")) > 0)),
	CONSTRAINT "assistente_solicitacoes_resumo_length" CHECK("assistente_solicitacoes"."resumo" IS NULL OR length("assistente_solicitacoes"."resumo") <= 1200),
	CONSTRAINT "assistente_solicitacoes_situacao_text" CHECK("assistente_solicitacoes"."situacao" IS NULL OR (typeof("assistente_solicitacoes"."situacao") = 'text' AND length(trim("assistente_solicitacoes"."situacao")) > 0)),
	CONSTRAINT "assistente_solicitacoes_situacao_domain" CHECK("assistente_solicitacoes"."situacao" IS NULL OR "assistente_solicitacoes"."situacao" IN ('nova', 'em_andamento', 'resolvida')),
	CONSTRAINT "assistente_solicitacoes_lida_em_text" CHECK("assistente_solicitacoes"."lida_em" IS NULL OR (typeof("assistente_solicitacoes"."lida_em") = 'text' AND length(trim("assistente_solicitacoes"."lida_em")) > 0)),
	CONSTRAINT "assistente_solicitacoes_lida_em_length" CHECK("assistente_solicitacoes"."lida_em" IS NULL OR length("assistente_solicitacoes"."lida_em") <= 24),
	CONSTRAINT "assistente_solicitacoes_lida_em_utc" CHECK("assistente_solicitacoes"."lida_em" IS NULL OR (length("assistente_solicitacoes"."lida_em")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."lida_em", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."lida_em", '+0 days') = "assistente_solicitacoes"."lida_em")),
	CONSTRAINT "assistente_solicitacoes_lida_por_text" CHECK("assistente_solicitacoes"."lida_por" IS NULL OR (typeof("assistente_solicitacoes"."lida_por") = 'text' AND length(trim("assistente_solicitacoes"."lida_por")) > 0)),
	CONSTRAINT "assistente_solicitacoes_lida_por_length" CHECK("assistente_solicitacoes"."lida_por" IS NULL OR length("assistente_solicitacoes"."lida_por") <= 36),
	CONSTRAINT "assistente_solicitacoes_lida_por_uuid" CHECK("assistente_solicitacoes"."lida_por" IS NULL OR (length("assistente_solicitacoes"."lida_por") = 36 AND substr("assistente_solicitacoes"."lida_por",9,1) = '-' AND substr("assistente_solicitacoes"."lida_por",14,1) = '-' AND substr("assistente_solicitacoes"."lida_por",19,1) = '-' AND substr("assistente_solicitacoes"."lida_por",24,1) = '-' AND length(replace("assistente_solicitacoes"."lida_por",'-','')) = 32 AND replace("assistente_solicitacoes"."lida_por",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "assistente_solicitacoes_resolvida_em_text" CHECK("assistente_solicitacoes"."resolvida_em" IS NULL OR (typeof("assistente_solicitacoes"."resolvida_em") = 'text' AND length(trim("assistente_solicitacoes"."resolvida_em")) > 0)),
	CONSTRAINT "assistente_solicitacoes_resolvida_em_length" CHECK("assistente_solicitacoes"."resolvida_em" IS NULL OR length("assistente_solicitacoes"."resolvida_em") <= 24),
	CONSTRAINT "assistente_solicitacoes_resolvida_em_utc" CHECK("assistente_solicitacoes"."resolvida_em" IS NULL OR (length("assistente_solicitacoes"."resolvida_em")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."resolvida_em", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "assistente_solicitacoes"."resolvida_em", '+0 days') = "assistente_solicitacoes"."resolvida_em")),
	CONSTRAINT "assistente_solicitacoes_resolvida_por_text" CHECK("assistente_solicitacoes"."resolvida_por" IS NULL OR (typeof("assistente_solicitacoes"."resolvida_por") = 'text' AND length(trim("assistente_solicitacoes"."resolvida_por")) > 0)),
	CONSTRAINT "assistente_solicitacoes_resolvida_por_length" CHECK("assistente_solicitacoes"."resolvida_por" IS NULL OR length("assistente_solicitacoes"."resolvida_por") <= 36),
	CONSTRAINT "assistente_solicitacoes_resolvida_por_uuid" CHECK("assistente_solicitacoes"."resolvida_por" IS NULL OR (length("assistente_solicitacoes"."resolvida_por") = 36 AND substr("assistente_solicitacoes"."resolvida_por",9,1) = '-' AND substr("assistente_solicitacoes"."resolvida_por",14,1) = '-' AND substr("assistente_solicitacoes"."resolvida_por",19,1) = '-' AND substr("assistente_solicitacoes"."resolvida_por",24,1) = '-' AND length(replace("assistente_solicitacoes"."resolvida_por",'-','')) = 32 AND replace("assistente_solicitacoes"."resolvida_por",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "assistente_solicitacoes_leitura" CHECK(("assistente_solicitacoes"."lida_em" IS NULL)=("assistente_solicitacoes"."lida_por" IS NULL)),
	CONSTRAINT "assistente_solicitacoes_resolucao" CHECK(("assistente_solicitacoes"."situacao"='resolvida' AND "assistente_solicitacoes"."resolvida_em" IS NOT NULL AND "assistente_solicitacoes"."resolvida_por" IS NOT NULL) OR ("assistente_solicitacoes"."situacao"!='resolvida' AND "assistente_solicitacoes"."resolvida_em" IS NULL AND "assistente_solicitacoes"."resolvida_por" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `assistente_solicitacoes_status_idx` ON `assistente_solicitacoes` (`situacao`,`lida_em`,`created_at`);--> statement-breakpoint
CREATE INDEX `assistente_solicitacoes_criador_idx` ON `assistente_solicitacoes` (`created_by`,`created_at`);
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
