CREATE TABLE `entrada_financeira_email` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`gmail_message_id` text(255) NOT NULL,
	`gmail_thread_id` text(255),
	`remetente` text(320),
	`assunto` text(500),
	`recebido_em` text(24),
	`anexo_nome` text(255),
	`anexo_ref` text(500),
	`extracao_json` text(8000),
	`confianca` text,
	`situacao` text DEFAULT 'pendente' NOT NULL,
	`despesa_id` text(36),
	`motivo` text(1000),
	`resolvida_em` text(24),
	`resolvida_por` text(36),
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`despesa_id`) REFERENCES `despesas`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`resolvida_por`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "entrada_financeira_email_id_text" CHECK("entrada_financeira_email"."id" IS NULL OR (typeof("entrada_financeira_email"."id") = 'text' AND length(trim("entrada_financeira_email"."id")) > 0)),
	CONSTRAINT "entrada_financeira_email_id_length" CHECK("entrada_financeira_email"."id" IS NULL OR length("entrada_financeira_email"."id") <= 36),
	CONSTRAINT "entrada_financeira_email_id_uuid" CHECK("entrada_financeira_email"."id" IS NULL OR (length("entrada_financeira_email"."id") = 36 AND substr("entrada_financeira_email"."id",9,1) = '-' AND substr("entrada_financeira_email"."id",14,1) = '-' AND substr("entrada_financeira_email"."id",19,1) = '-' AND substr("entrada_financeira_email"."id",24,1) = '-' AND length(replace("entrada_financeira_email"."id",'-','')) = 32 AND replace("entrada_financeira_email"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "entrada_financeira_email_created_at_text" CHECK("entrada_financeira_email"."created_at" IS NULL OR (typeof("entrada_financeira_email"."created_at") = 'text' AND length(trim("entrada_financeira_email"."created_at")) > 0)),
	CONSTRAINT "entrada_financeira_email_created_at_length" CHECK("entrada_financeira_email"."created_at" IS NULL OR length("entrada_financeira_email"."created_at") <= 24),
	CONSTRAINT "entrada_financeira_email_created_at_utc" CHECK("entrada_financeira_email"."created_at" IS NULL OR (length("entrada_financeira_email"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."created_at", '+0 days') = "entrada_financeira_email"."created_at")),
	CONSTRAINT "entrada_financeira_email_created_by_text" CHECK("entrada_financeira_email"."created_by" IS NULL OR (typeof("entrada_financeira_email"."created_by") = 'text' AND length(trim("entrada_financeira_email"."created_by")) > 0)),
	CONSTRAINT "entrada_financeira_email_created_by_length" CHECK("entrada_financeira_email"."created_by" IS NULL OR length("entrada_financeira_email"."created_by") <= 36),
	CONSTRAINT "entrada_financeira_email_created_by_uuid" CHECK("entrada_financeira_email"."created_by" IS NULL OR (length("entrada_financeira_email"."created_by") = 36 AND substr("entrada_financeira_email"."created_by",9,1) = '-' AND substr("entrada_financeira_email"."created_by",14,1) = '-' AND substr("entrada_financeira_email"."created_by",19,1) = '-' AND substr("entrada_financeira_email"."created_by",24,1) = '-' AND length(replace("entrada_financeira_email"."created_by",'-','')) = 32 AND replace("entrada_financeira_email"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "entrada_financeira_email_updated_at_text" CHECK("entrada_financeira_email"."updated_at" IS NULL OR (typeof("entrada_financeira_email"."updated_at") = 'text' AND length(trim("entrada_financeira_email"."updated_at")) > 0)),
	CONSTRAINT "entrada_financeira_email_updated_at_length" CHECK("entrada_financeira_email"."updated_at" IS NULL OR length("entrada_financeira_email"."updated_at") <= 24),
	CONSTRAINT "entrada_financeira_email_updated_at_utc" CHECK("entrada_financeira_email"."updated_at" IS NULL OR (length("entrada_financeira_email"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."updated_at", '+0 days') = "entrada_financeira_email"."updated_at")),
	CONSTRAINT "entrada_financeira_email_updated_by_text" CHECK("entrada_financeira_email"."updated_by" IS NULL OR (typeof("entrada_financeira_email"."updated_by") = 'text' AND length(trim("entrada_financeira_email"."updated_by")) > 0)),
	CONSTRAINT "entrada_financeira_email_updated_by_length" CHECK("entrada_financeira_email"."updated_by" IS NULL OR length("entrada_financeira_email"."updated_by") <= 36),
	CONSTRAINT "entrada_financeira_email_updated_by_uuid" CHECK("entrada_financeira_email"."updated_by" IS NULL OR (length("entrada_financeira_email"."updated_by") = 36 AND substr("entrada_financeira_email"."updated_by",9,1) = '-' AND substr("entrada_financeira_email"."updated_by",14,1) = '-' AND substr("entrada_financeira_email"."updated_by",19,1) = '-' AND substr("entrada_financeira_email"."updated_by",24,1) = '-' AND length(replace("entrada_financeira_email"."updated_by",'-','')) = 32 AND replace("entrada_financeira_email"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "entrada_financeira_email_gmail_message_id_text" CHECK("entrada_financeira_email"."gmail_message_id" IS NULL OR (typeof("entrada_financeira_email"."gmail_message_id") = 'text' AND length(trim("entrada_financeira_email"."gmail_message_id")) > 0)),
	CONSTRAINT "entrada_financeira_email_gmail_message_id_length" CHECK("entrada_financeira_email"."gmail_message_id" IS NULL OR length("entrada_financeira_email"."gmail_message_id") <= 255),
	CONSTRAINT "entrada_financeira_email_gmail_thread_id_text" CHECK("entrada_financeira_email"."gmail_thread_id" IS NULL OR (typeof("entrada_financeira_email"."gmail_thread_id") = 'text' AND length(trim("entrada_financeira_email"."gmail_thread_id")) > 0)),
	CONSTRAINT "entrada_financeira_email_gmail_thread_id_length" CHECK("entrada_financeira_email"."gmail_thread_id" IS NULL OR length("entrada_financeira_email"."gmail_thread_id") <= 255),
	CONSTRAINT "entrada_financeira_email_remetente_text" CHECK("entrada_financeira_email"."remetente" IS NULL OR (typeof("entrada_financeira_email"."remetente") = 'text' AND length(trim("entrada_financeira_email"."remetente")) > 0)),
	CONSTRAINT "entrada_financeira_email_remetente_length" CHECK("entrada_financeira_email"."remetente" IS NULL OR length("entrada_financeira_email"."remetente") <= 320),
	CONSTRAINT "entrada_financeira_email_assunto_text" CHECK("entrada_financeira_email"."assunto" IS NULL OR (typeof("entrada_financeira_email"."assunto") = 'text' AND length(trim("entrada_financeira_email"."assunto")) > 0)),
	CONSTRAINT "entrada_financeira_email_assunto_length" CHECK("entrada_financeira_email"."assunto" IS NULL OR length("entrada_financeira_email"."assunto") <= 500),
	CONSTRAINT "entrada_financeira_email_recebido_em_text" CHECK("entrada_financeira_email"."recebido_em" IS NULL OR (typeof("entrada_financeira_email"."recebido_em") = 'text' AND length(trim("entrada_financeira_email"."recebido_em")) > 0)),
	CONSTRAINT "entrada_financeira_email_recebido_em_length" CHECK("entrada_financeira_email"."recebido_em" IS NULL OR length("entrada_financeira_email"."recebido_em") <= 24),
	CONSTRAINT "entrada_financeira_email_recebido_em_utc" CHECK("entrada_financeira_email"."recebido_em" IS NULL OR (length("entrada_financeira_email"."recebido_em")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."recebido_em", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."recebido_em", '+0 days') = "entrada_financeira_email"."recebido_em")),
	CONSTRAINT "entrada_financeira_email_anexo_nome_text" CHECK("entrada_financeira_email"."anexo_nome" IS NULL OR (typeof("entrada_financeira_email"."anexo_nome") = 'text' AND length(trim("entrada_financeira_email"."anexo_nome")) > 0)),
	CONSTRAINT "entrada_financeira_email_anexo_nome_length" CHECK("entrada_financeira_email"."anexo_nome" IS NULL OR length("entrada_financeira_email"."anexo_nome") <= 255),
	CONSTRAINT "entrada_financeira_email_anexo_ref_text" CHECK("entrada_financeira_email"."anexo_ref" IS NULL OR (typeof("entrada_financeira_email"."anexo_ref") = 'text' AND length(trim("entrada_financeira_email"."anexo_ref")) > 0)),
	CONSTRAINT "entrada_financeira_email_anexo_ref_length" CHECK("entrada_financeira_email"."anexo_ref" IS NULL OR length("entrada_financeira_email"."anexo_ref") <= 500),
	CONSTRAINT "entrada_financeira_email_extracao_json_text" CHECK("entrada_financeira_email"."extracao_json" IS NULL OR (typeof("entrada_financeira_email"."extracao_json") = 'text' AND length(trim("entrada_financeira_email"."extracao_json")) > 0)),
	CONSTRAINT "entrada_financeira_email_extracao_json_length" CHECK("entrada_financeira_email"."extracao_json" IS NULL OR length("entrada_financeira_email"."extracao_json") <= 8000),
	CONSTRAINT "entrada_financeira_email_confianca_text" CHECK("entrada_financeira_email"."confianca" IS NULL OR (typeof("entrada_financeira_email"."confianca") = 'text' AND length(trim("entrada_financeira_email"."confianca")) > 0)),
	CONSTRAINT "entrada_financeira_email_confianca_domain" CHECK("entrada_financeira_email"."confianca" IS NULL OR "entrada_financeira_email"."confianca" IN ('alta', 'media', 'baixa')),
	CONSTRAINT "entrada_financeira_email_situacao_text" CHECK("entrada_financeira_email"."situacao" IS NULL OR (typeof("entrada_financeira_email"."situacao") = 'text' AND length(trim("entrada_financeira_email"."situacao")) > 0)),
	CONSTRAINT "entrada_financeira_email_situacao_domain" CHECK("entrada_financeira_email"."situacao" IS NULL OR "entrada_financeira_email"."situacao" IN ('pendente', 'cadastrada', 'duplicada', 'descartada')),
	CONSTRAINT "entrada_financeira_email_despesa_id_text" CHECK("entrada_financeira_email"."despesa_id" IS NULL OR (typeof("entrada_financeira_email"."despesa_id") = 'text' AND length(trim("entrada_financeira_email"."despesa_id")) > 0)),
	CONSTRAINT "entrada_financeira_email_despesa_id_length" CHECK("entrada_financeira_email"."despesa_id" IS NULL OR length("entrada_financeira_email"."despesa_id") <= 36),
	CONSTRAINT "entrada_financeira_email_despesa_id_uuid" CHECK("entrada_financeira_email"."despesa_id" IS NULL OR (length("entrada_financeira_email"."despesa_id") = 36 AND substr("entrada_financeira_email"."despesa_id",9,1) = '-' AND substr("entrada_financeira_email"."despesa_id",14,1) = '-' AND substr("entrada_financeira_email"."despesa_id",19,1) = '-' AND substr("entrada_financeira_email"."despesa_id",24,1) = '-' AND length(replace("entrada_financeira_email"."despesa_id",'-','')) = 32 AND replace("entrada_financeira_email"."despesa_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "entrada_financeira_email_motivo_text" CHECK("entrada_financeira_email"."motivo" IS NULL OR (typeof("entrada_financeira_email"."motivo") = 'text' AND length(trim("entrada_financeira_email"."motivo")) > 0)),
	CONSTRAINT "entrada_financeira_email_motivo_length" CHECK("entrada_financeira_email"."motivo" IS NULL OR length("entrada_financeira_email"."motivo") <= 1000),
	CONSTRAINT "entrada_financeira_email_resolvida_em_text" CHECK("entrada_financeira_email"."resolvida_em" IS NULL OR (typeof("entrada_financeira_email"."resolvida_em") = 'text' AND length(trim("entrada_financeira_email"."resolvida_em")) > 0)),
	CONSTRAINT "entrada_financeira_email_resolvida_em_length" CHECK("entrada_financeira_email"."resolvida_em" IS NULL OR length("entrada_financeira_email"."resolvida_em") <= 24),
	CONSTRAINT "entrada_financeira_email_resolvida_em_utc" CHECK("entrada_financeira_email"."resolvida_em" IS NULL OR (length("entrada_financeira_email"."resolvida_em")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."resolvida_em", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "entrada_financeira_email"."resolvida_em", '+0 days') = "entrada_financeira_email"."resolvida_em")),
	CONSTRAINT "entrada_financeira_email_resolvida_por_text" CHECK("entrada_financeira_email"."resolvida_por" IS NULL OR (typeof("entrada_financeira_email"."resolvida_por") = 'text' AND length(trim("entrada_financeira_email"."resolvida_por")) > 0)),
	CONSTRAINT "entrada_financeira_email_resolvida_por_length" CHECK("entrada_financeira_email"."resolvida_por" IS NULL OR length("entrada_financeira_email"."resolvida_por") <= 36),
	CONSTRAINT "entrada_financeira_email_resolvida_por_uuid" CHECK("entrada_financeira_email"."resolvida_por" IS NULL OR (length("entrada_financeira_email"."resolvida_por") = 36 AND substr("entrada_financeira_email"."resolvida_por",9,1) = '-' AND substr("entrada_financeira_email"."resolvida_por",14,1) = '-' AND substr("entrada_financeira_email"."resolvida_por",19,1) = '-' AND substr("entrada_financeira_email"."resolvida_por",24,1) = '-' AND length(replace("entrada_financeira_email"."resolvida_por",'-','')) = 32 AND replace("entrada_financeira_email"."resolvida_por",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "entrada_financeira_email_resolucao" CHECK(("entrada_financeira_email"."situacao"='pendente' AND "entrada_financeira_email"."resolvida_em" IS NULL AND "entrada_financeira_email"."resolvida_por" IS NULL) OR ("entrada_financeira_email"."situacao"!='pendente' AND "entrada_financeira_email"."resolvida_em" IS NOT NULL AND "entrada_financeira_email"."resolvida_por" IS NOT NULL)),
	CONSTRAINT "entrada_financeira_email_despesa" CHECK("entrada_financeira_email"."despesa_id" IS NULL OR "entrada_financeira_email"."situacao" IN ('cadastrada','duplicada'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `entrada_financeira_email_msg_uq` ON `entrada_financeira_email` (`gmail_message_id`);--> statement-breakpoint
CREATE INDEX `entrada_financeira_email_status_idx` ON `entrada_financeira_email` (`situacao`,`created_at`);--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_context_insert BEFORE INSERT ON entrada_financeira_email
WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_author_insert BEFORE INSERT ON entrada_financeira_email
WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
  OR NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_audit_insert AFTER INSERT ON entrada_financeira_email BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'entrada_financeira_email',NEW.id,'insert',motivo,NULL,
    json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'gmail_message_id',NEW.gmail_message_id,'situacao',NEW.situacao,'confianca',NEW.confianca)
  FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','entrada_financeira_email','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_context_update BEFORE UPDATE ON entrada_financeira_email
WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_identity BEFORE UPDATE ON entrada_financeira_email
WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR NEW.gmail_message_id IS NOT OLD.gmail_message_id OR NEW.gmail_thread_id IS NOT OLD.gmail_thread_id
  OR NEW.remetente IS NOT OLD.remetente OR NEW.assunto IS NOT OLD.assunto OR NEW.recebido_em IS NOT OLD.recebido_em
  OR NEW.anexo_nome IS NOT OLD.anexo_nome OR NEW.anexo_ref IS NOT OLD.anexo_ref
  OR NEW.extracao_json IS NOT OLD.extracao_json OR NEW.confianca IS NOT OLD.confianca
BEGIN SELECT RAISE(ABORT,'Origem e extração da entrada de e-mail são imutáveis'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_status_transition BEFORE UPDATE ON entrada_financeira_email
WHEN NEW.situacao IS NOT OLD.situacao AND NOT (OLD.situacao='pendente' AND NEW.situacao IN ('cadastrada','duplicada','descartada'))
BEGIN SELECT RAISE(ABORT,'A situação da entrada só avança a partir de pendente'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_author_update BEFORE UPDATE ON entrada_financeira_email
WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_updated_at BEFORE UPDATE ON entrada_financeira_email
WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1)
BEGIN SELECT RAISE(ABORT,'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_audit_update AFTER UPDATE ON entrada_financeira_email BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'entrada_financeira_email',NEW.id,'update',motivo,
    json_object('id',OLD.id,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'situacao',OLD.situacao,'despesa_id',OLD.despesa_id,'motivo',OLD.motivo,'resolvida_em',OLD.resolvida_em,'resolvida_por',OLD.resolvida_por),
    json_object('id',NEW.id,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'situacao',NEW.situacao,'despesa_id',NEW.despesa_id,'motivo',NEW.motivo,'resolvida_em',NEW.resolvida_em,'resolvida_por',NEW.resolvida_por)
  FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER entrada_financeira_email_no_delete BEFORE DELETE ON entrada_financeira_email
BEGIN SELECT RAISE(ABORT,'Entradas financeiras de e-mail não podem ser excluídas'); END;