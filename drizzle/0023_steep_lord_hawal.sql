CREATE TABLE `despesa_classificacoes` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`despesa_id` text(36) NOT NULL,
	`imovel_id` text(36) NOT NULL,
	`unidade_id` text(36),
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`despesa_id`) REFERENCES `despesas`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`imovel_id`) REFERENCES `imoveis`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "despesa_classificacoes_id_text" CHECK("despesa_classificacoes"."id" IS NULL OR (typeof("despesa_classificacoes"."id") = 'text' AND length(trim("despesa_classificacoes"."id")) > 0)),
	CONSTRAINT "despesa_classificacoes_id_length" CHECK("despesa_classificacoes"."id" IS NULL OR length("despesa_classificacoes"."id") <= 36),
	CONSTRAINT "despesa_classificacoes_id_uuid" CHECK("despesa_classificacoes"."id" IS NULL OR (length("despesa_classificacoes"."id") = 36 AND substr("despesa_classificacoes"."id",9,1) = '-' AND substr("despesa_classificacoes"."id",14,1) = '-' AND substr("despesa_classificacoes"."id",19,1) = '-' AND substr("despesa_classificacoes"."id",24,1) = '-' AND length(replace("despesa_classificacoes"."id",'-','')) = 32 AND replace("despesa_classificacoes"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_classificacoes_created_at_text" CHECK("despesa_classificacoes"."created_at" IS NULL OR (typeof("despesa_classificacoes"."created_at") = 'text' AND length(trim("despesa_classificacoes"."created_at")) > 0)),
	CONSTRAINT "despesa_classificacoes_created_at_length" CHECK("despesa_classificacoes"."created_at" IS NULL OR length("despesa_classificacoes"."created_at") <= 24),
	CONSTRAINT "despesa_classificacoes_created_at_utc" CHECK("despesa_classificacoes"."created_at" IS NULL OR (length("despesa_classificacoes"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_classificacoes"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_classificacoes"."created_at", '+0 days') = "despesa_classificacoes"."created_at")),
	CONSTRAINT "despesa_classificacoes_created_by_text" CHECK("despesa_classificacoes"."created_by" IS NULL OR (typeof("despesa_classificacoes"."created_by") = 'text' AND length(trim("despesa_classificacoes"."created_by")) > 0)),
	CONSTRAINT "despesa_classificacoes_created_by_length" CHECK("despesa_classificacoes"."created_by" IS NULL OR length("despesa_classificacoes"."created_by") <= 36),
	CONSTRAINT "despesa_classificacoes_created_by_uuid" CHECK("despesa_classificacoes"."created_by" IS NULL OR (length("despesa_classificacoes"."created_by") = 36 AND substr("despesa_classificacoes"."created_by",9,1) = '-' AND substr("despesa_classificacoes"."created_by",14,1) = '-' AND substr("despesa_classificacoes"."created_by",19,1) = '-' AND substr("despesa_classificacoes"."created_by",24,1) = '-' AND length(replace("despesa_classificacoes"."created_by",'-','')) = 32 AND replace("despesa_classificacoes"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_classificacoes_updated_at_text" CHECK("despesa_classificacoes"."updated_at" IS NULL OR (typeof("despesa_classificacoes"."updated_at") = 'text' AND length(trim("despesa_classificacoes"."updated_at")) > 0)),
	CONSTRAINT "despesa_classificacoes_updated_at_length" CHECK("despesa_classificacoes"."updated_at" IS NULL OR length("despesa_classificacoes"."updated_at") <= 24),
	CONSTRAINT "despesa_classificacoes_updated_at_utc" CHECK("despesa_classificacoes"."updated_at" IS NULL OR (length("despesa_classificacoes"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_classificacoes"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_classificacoes"."updated_at", '+0 days') = "despesa_classificacoes"."updated_at")),
	CONSTRAINT "despesa_classificacoes_updated_by_text" CHECK("despesa_classificacoes"."updated_by" IS NULL OR (typeof("despesa_classificacoes"."updated_by") = 'text' AND length(trim("despesa_classificacoes"."updated_by")) > 0)),
	CONSTRAINT "despesa_classificacoes_updated_by_length" CHECK("despesa_classificacoes"."updated_by" IS NULL OR length("despesa_classificacoes"."updated_by") <= 36),
	CONSTRAINT "despesa_classificacoes_updated_by_uuid" CHECK("despesa_classificacoes"."updated_by" IS NULL OR (length("despesa_classificacoes"."updated_by") = 36 AND substr("despesa_classificacoes"."updated_by",9,1) = '-' AND substr("despesa_classificacoes"."updated_by",14,1) = '-' AND substr("despesa_classificacoes"."updated_by",19,1) = '-' AND substr("despesa_classificacoes"."updated_by",24,1) = '-' AND length(replace("despesa_classificacoes"."updated_by",'-','')) = 32 AND replace("despesa_classificacoes"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_classificacoes_despesa_id_text" CHECK("despesa_classificacoes"."despesa_id" IS NULL OR (typeof("despesa_classificacoes"."despesa_id") = 'text' AND length(trim("despesa_classificacoes"."despesa_id")) > 0)),
	CONSTRAINT "despesa_classificacoes_despesa_id_length" CHECK("despesa_classificacoes"."despesa_id" IS NULL OR length("despesa_classificacoes"."despesa_id") <= 36),
	CONSTRAINT "despesa_classificacoes_despesa_id_uuid" CHECK("despesa_classificacoes"."despesa_id" IS NULL OR (length("despesa_classificacoes"."despesa_id") = 36 AND substr("despesa_classificacoes"."despesa_id",9,1) = '-' AND substr("despesa_classificacoes"."despesa_id",14,1) = '-' AND substr("despesa_classificacoes"."despesa_id",19,1) = '-' AND substr("despesa_classificacoes"."despesa_id",24,1) = '-' AND length(replace("despesa_classificacoes"."despesa_id",'-','')) = 32 AND replace("despesa_classificacoes"."despesa_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_classificacoes_imovel_id_text" CHECK("despesa_classificacoes"."imovel_id" IS NULL OR (typeof("despesa_classificacoes"."imovel_id") = 'text' AND length(trim("despesa_classificacoes"."imovel_id")) > 0)),
	CONSTRAINT "despesa_classificacoes_imovel_id_length" CHECK("despesa_classificacoes"."imovel_id" IS NULL OR length("despesa_classificacoes"."imovel_id") <= 36),
	CONSTRAINT "despesa_classificacoes_imovel_id_uuid" CHECK("despesa_classificacoes"."imovel_id" IS NULL OR (length("despesa_classificacoes"."imovel_id") = 36 AND substr("despesa_classificacoes"."imovel_id",9,1) = '-' AND substr("despesa_classificacoes"."imovel_id",14,1) = '-' AND substr("despesa_classificacoes"."imovel_id",19,1) = '-' AND substr("despesa_classificacoes"."imovel_id",24,1) = '-' AND length(replace("despesa_classificacoes"."imovel_id",'-','')) = 32 AND replace("despesa_classificacoes"."imovel_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_classificacoes_unidade_id_text" CHECK("despesa_classificacoes"."unidade_id" IS NULL OR (typeof("despesa_classificacoes"."unidade_id") = 'text' AND length(trim("despesa_classificacoes"."unidade_id")) > 0)),
	CONSTRAINT "despesa_classificacoes_unidade_id_length" CHECK("despesa_classificacoes"."unidade_id" IS NULL OR length("despesa_classificacoes"."unidade_id") <= 36),
	CONSTRAINT "despesa_classificacoes_unidade_id_uuid" CHECK("despesa_classificacoes"."unidade_id" IS NULL OR (length("despesa_classificacoes"."unidade_id") = 36 AND substr("despesa_classificacoes"."unidade_id",9,1) = '-' AND substr("despesa_classificacoes"."unidade_id",14,1) = '-' AND substr("despesa_classificacoes"."unidade_id",19,1) = '-' AND substr("despesa_classificacoes"."unidade_id",24,1) = '-' AND length(replace("despesa_classificacoes"."unidade_id",'-','')) = 32 AND replace("despesa_classificacoes"."unidade_id",'-','') NOT GLOB '*[^0-9a-f]*'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `despesa_classificacoes_despesa_uq` ON `despesa_classificacoes` (`despesa_id`);--> statement-breakpoint
CREATE INDEX `despesa_classificacoes_imovel_idx` ON `despesa_classificacoes` (`imovel_id`,`unidade_id`,`despesa_id`);--> statement-breakpoint
CREATE INDEX `despesa_classificacoes_unidade_idx` ON `despesa_classificacoes` (`unidade_id`,`despesa_id`);--> statement-breakpoint
CREATE TABLE `despesa_rateio_unidades` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`despesa_id` text(36) NOT NULL,
	`unidade_id` text(36) NOT NULL,
	`valor` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`despesa_id`) REFERENCES `despesas`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "despesa_rateio_unidades_id_text" CHECK("despesa_rateio_unidades"."id" IS NULL OR (typeof("despesa_rateio_unidades"."id") = 'text' AND length(trim("despesa_rateio_unidades"."id")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_id_length" CHECK("despesa_rateio_unidades"."id" IS NULL OR length("despesa_rateio_unidades"."id") <= 36),
	CONSTRAINT "despesa_rateio_unidades_id_uuid" CHECK("despesa_rateio_unidades"."id" IS NULL OR (length("despesa_rateio_unidades"."id") = 36 AND substr("despesa_rateio_unidades"."id",9,1) = '-' AND substr("despesa_rateio_unidades"."id",14,1) = '-' AND substr("despesa_rateio_unidades"."id",19,1) = '-' AND substr("despesa_rateio_unidades"."id",24,1) = '-' AND length(replace("despesa_rateio_unidades"."id",'-','')) = 32 AND replace("despesa_rateio_unidades"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_rateio_unidades_created_at_text" CHECK("despesa_rateio_unidades"."created_at" IS NULL OR (typeof("despesa_rateio_unidades"."created_at") = 'text' AND length(trim("despesa_rateio_unidades"."created_at")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_created_at_length" CHECK("despesa_rateio_unidades"."created_at" IS NULL OR length("despesa_rateio_unidades"."created_at") <= 24),
	CONSTRAINT "despesa_rateio_unidades_created_at_utc" CHECK("despesa_rateio_unidades"."created_at" IS NULL OR (length("despesa_rateio_unidades"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_rateio_unidades"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_rateio_unidades"."created_at", '+0 days') = "despesa_rateio_unidades"."created_at")),
	CONSTRAINT "despesa_rateio_unidades_created_by_text" CHECK("despesa_rateio_unidades"."created_by" IS NULL OR (typeof("despesa_rateio_unidades"."created_by") = 'text' AND length(trim("despesa_rateio_unidades"."created_by")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_created_by_length" CHECK("despesa_rateio_unidades"."created_by" IS NULL OR length("despesa_rateio_unidades"."created_by") <= 36),
	CONSTRAINT "despesa_rateio_unidades_created_by_uuid" CHECK("despesa_rateio_unidades"."created_by" IS NULL OR (length("despesa_rateio_unidades"."created_by") = 36 AND substr("despesa_rateio_unidades"."created_by",9,1) = '-' AND substr("despesa_rateio_unidades"."created_by",14,1) = '-' AND substr("despesa_rateio_unidades"."created_by",19,1) = '-' AND substr("despesa_rateio_unidades"."created_by",24,1) = '-' AND length(replace("despesa_rateio_unidades"."created_by",'-','')) = 32 AND replace("despesa_rateio_unidades"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_rateio_unidades_updated_at_text" CHECK("despesa_rateio_unidades"."updated_at" IS NULL OR (typeof("despesa_rateio_unidades"."updated_at") = 'text' AND length(trim("despesa_rateio_unidades"."updated_at")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_updated_at_length" CHECK("despesa_rateio_unidades"."updated_at" IS NULL OR length("despesa_rateio_unidades"."updated_at") <= 24),
	CONSTRAINT "despesa_rateio_unidades_updated_at_utc" CHECK("despesa_rateio_unidades"."updated_at" IS NULL OR (length("despesa_rateio_unidades"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_rateio_unidades"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "despesa_rateio_unidades"."updated_at", '+0 days') = "despesa_rateio_unidades"."updated_at")),
	CONSTRAINT "despesa_rateio_unidades_updated_by_text" CHECK("despesa_rateio_unidades"."updated_by" IS NULL OR (typeof("despesa_rateio_unidades"."updated_by") = 'text' AND length(trim("despesa_rateio_unidades"."updated_by")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_updated_by_length" CHECK("despesa_rateio_unidades"."updated_by" IS NULL OR length("despesa_rateio_unidades"."updated_by") <= 36),
	CONSTRAINT "despesa_rateio_unidades_updated_by_uuid" CHECK("despesa_rateio_unidades"."updated_by" IS NULL OR (length("despesa_rateio_unidades"."updated_by") = 36 AND substr("despesa_rateio_unidades"."updated_by",9,1) = '-' AND substr("despesa_rateio_unidades"."updated_by",14,1) = '-' AND substr("despesa_rateio_unidades"."updated_by",19,1) = '-' AND substr("despesa_rateio_unidades"."updated_by",24,1) = '-' AND length(replace("despesa_rateio_unidades"."updated_by",'-','')) = 32 AND replace("despesa_rateio_unidades"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_rateio_unidades_despesa_id_text" CHECK("despesa_rateio_unidades"."despesa_id" IS NULL OR (typeof("despesa_rateio_unidades"."despesa_id") = 'text' AND length(trim("despesa_rateio_unidades"."despesa_id")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_despesa_id_length" CHECK("despesa_rateio_unidades"."despesa_id" IS NULL OR length("despesa_rateio_unidades"."despesa_id") <= 36),
	CONSTRAINT "despesa_rateio_unidades_despesa_id_uuid" CHECK("despesa_rateio_unidades"."despesa_id" IS NULL OR (length("despesa_rateio_unidades"."despesa_id") = 36 AND substr("despesa_rateio_unidades"."despesa_id",9,1) = '-' AND substr("despesa_rateio_unidades"."despesa_id",14,1) = '-' AND substr("despesa_rateio_unidades"."despesa_id",19,1) = '-' AND substr("despesa_rateio_unidades"."despesa_id",24,1) = '-' AND length(replace("despesa_rateio_unidades"."despesa_id",'-','')) = 32 AND replace("despesa_rateio_unidades"."despesa_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_rateio_unidades_unidade_id_text" CHECK("despesa_rateio_unidades"."unidade_id" IS NULL OR (typeof("despesa_rateio_unidades"."unidade_id") = 'text' AND length(trim("despesa_rateio_unidades"."unidade_id")) > 0)),
	CONSTRAINT "despesa_rateio_unidades_unidade_id_length" CHECK("despesa_rateio_unidades"."unidade_id" IS NULL OR length("despesa_rateio_unidades"."unidade_id") <= 36),
	CONSTRAINT "despesa_rateio_unidades_unidade_id_uuid" CHECK("despesa_rateio_unidades"."unidade_id" IS NULL OR (length("despesa_rateio_unidades"."unidade_id") = 36 AND substr("despesa_rateio_unidades"."unidade_id",9,1) = '-' AND substr("despesa_rateio_unidades"."unidade_id",14,1) = '-' AND substr("despesa_rateio_unidades"."unidade_id",19,1) = '-' AND substr("despesa_rateio_unidades"."unidade_id",24,1) = '-' AND length(replace("despesa_rateio_unidades"."unidade_id",'-','')) = 32 AND replace("despesa_rateio_unidades"."unidade_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "despesa_rateio_unidades_valor_integer" CHECK("despesa_rateio_unidades"."valor" IS NULL OR typeof("despesa_rateio_unidades"."valor") = 'integer'),
	CONSTRAINT "despesa_rateio_unidades_valor_range" CHECK("despesa_rateio_unidades"."valor" IS NULL OR "despesa_rateio_unidades"."valor" BETWEEN 0 AND 999999999999999),
	CONSTRAINT "despesa_rateio_unidades_valor" CHECK("despesa_rateio_unidades"."valor">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `despesa_rateio_unidades_uq` ON `despesa_rateio_unidades` (`despesa_id`,`unidade_id`);--> statement-breakpoint
CREATE INDEX `despesa_rateio_unidades_unidade_idx` ON `despesa_rateio_unidades` (`unidade_id`,`despesa_id`);--> statement-breakpoint
CREATE TABLE `rateio_regra_socios` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`regra_id` text(36) NOT NULL,
	`socio_id` text(36) NOT NULL,
	`percentual` integer NOT NULL,
	`ordem` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`regra_id`) REFERENCES `rateio_regras`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`socio_id`) REFERENCES `socios`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "rateio_regra_socios_id_text" CHECK("rateio_regra_socios"."id" IS NULL OR (typeof("rateio_regra_socios"."id") = 'text' AND length(trim("rateio_regra_socios"."id")) > 0)),
	CONSTRAINT "rateio_regra_socios_id_length" CHECK("rateio_regra_socios"."id" IS NULL OR length("rateio_regra_socios"."id") <= 36),
	CONSTRAINT "rateio_regra_socios_id_uuid" CHECK("rateio_regra_socios"."id" IS NULL OR (length("rateio_regra_socios"."id") = 36 AND substr("rateio_regra_socios"."id",9,1) = '-' AND substr("rateio_regra_socios"."id",14,1) = '-' AND substr("rateio_regra_socios"."id",19,1) = '-' AND substr("rateio_regra_socios"."id",24,1) = '-' AND length(replace("rateio_regra_socios"."id",'-','')) = 32 AND replace("rateio_regra_socios"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regra_socios_created_at_text" CHECK("rateio_regra_socios"."created_at" IS NULL OR (typeof("rateio_regra_socios"."created_at") = 'text' AND length(trim("rateio_regra_socios"."created_at")) > 0)),
	CONSTRAINT "rateio_regra_socios_created_at_length" CHECK("rateio_regra_socios"."created_at" IS NULL OR length("rateio_regra_socios"."created_at") <= 24),
	CONSTRAINT "rateio_regra_socios_created_at_utc" CHECK("rateio_regra_socios"."created_at" IS NULL OR (length("rateio_regra_socios"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regra_socios"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regra_socios"."created_at", '+0 days') = "rateio_regra_socios"."created_at")),
	CONSTRAINT "rateio_regra_socios_created_by_text" CHECK("rateio_regra_socios"."created_by" IS NULL OR (typeof("rateio_regra_socios"."created_by") = 'text' AND length(trim("rateio_regra_socios"."created_by")) > 0)),
	CONSTRAINT "rateio_regra_socios_created_by_length" CHECK("rateio_regra_socios"."created_by" IS NULL OR length("rateio_regra_socios"."created_by") <= 36),
	CONSTRAINT "rateio_regra_socios_created_by_uuid" CHECK("rateio_regra_socios"."created_by" IS NULL OR (length("rateio_regra_socios"."created_by") = 36 AND substr("rateio_regra_socios"."created_by",9,1) = '-' AND substr("rateio_regra_socios"."created_by",14,1) = '-' AND substr("rateio_regra_socios"."created_by",19,1) = '-' AND substr("rateio_regra_socios"."created_by",24,1) = '-' AND length(replace("rateio_regra_socios"."created_by",'-','')) = 32 AND replace("rateio_regra_socios"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regra_socios_updated_at_text" CHECK("rateio_regra_socios"."updated_at" IS NULL OR (typeof("rateio_regra_socios"."updated_at") = 'text' AND length(trim("rateio_regra_socios"."updated_at")) > 0)),
	CONSTRAINT "rateio_regra_socios_updated_at_length" CHECK("rateio_regra_socios"."updated_at" IS NULL OR length("rateio_regra_socios"."updated_at") <= 24),
	CONSTRAINT "rateio_regra_socios_updated_at_utc" CHECK("rateio_regra_socios"."updated_at" IS NULL OR (length("rateio_regra_socios"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regra_socios"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regra_socios"."updated_at", '+0 days') = "rateio_regra_socios"."updated_at")),
	CONSTRAINT "rateio_regra_socios_updated_by_text" CHECK("rateio_regra_socios"."updated_by" IS NULL OR (typeof("rateio_regra_socios"."updated_by") = 'text' AND length(trim("rateio_regra_socios"."updated_by")) > 0)),
	CONSTRAINT "rateio_regra_socios_updated_by_length" CHECK("rateio_regra_socios"."updated_by" IS NULL OR length("rateio_regra_socios"."updated_by") <= 36),
	CONSTRAINT "rateio_regra_socios_updated_by_uuid" CHECK("rateio_regra_socios"."updated_by" IS NULL OR (length("rateio_regra_socios"."updated_by") = 36 AND substr("rateio_regra_socios"."updated_by",9,1) = '-' AND substr("rateio_regra_socios"."updated_by",14,1) = '-' AND substr("rateio_regra_socios"."updated_by",19,1) = '-' AND substr("rateio_regra_socios"."updated_by",24,1) = '-' AND length(replace("rateio_regra_socios"."updated_by",'-','')) = 32 AND replace("rateio_regra_socios"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regra_socios_regra_id_text" CHECK("rateio_regra_socios"."regra_id" IS NULL OR (typeof("rateio_regra_socios"."regra_id") = 'text' AND length(trim("rateio_regra_socios"."regra_id")) > 0)),
	CONSTRAINT "rateio_regra_socios_regra_id_length" CHECK("rateio_regra_socios"."regra_id" IS NULL OR length("rateio_regra_socios"."regra_id") <= 36),
	CONSTRAINT "rateio_regra_socios_regra_id_uuid" CHECK("rateio_regra_socios"."regra_id" IS NULL OR (length("rateio_regra_socios"."regra_id") = 36 AND substr("rateio_regra_socios"."regra_id",9,1) = '-' AND substr("rateio_regra_socios"."regra_id",14,1) = '-' AND substr("rateio_regra_socios"."regra_id",19,1) = '-' AND substr("rateio_regra_socios"."regra_id",24,1) = '-' AND length(replace("rateio_regra_socios"."regra_id",'-','')) = 32 AND replace("rateio_regra_socios"."regra_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regra_socios_socio_id_text" CHECK("rateio_regra_socios"."socio_id" IS NULL OR (typeof("rateio_regra_socios"."socio_id") = 'text' AND length(trim("rateio_regra_socios"."socio_id")) > 0)),
	CONSTRAINT "rateio_regra_socios_socio_id_length" CHECK("rateio_regra_socios"."socio_id" IS NULL OR length("rateio_regra_socios"."socio_id") <= 36),
	CONSTRAINT "rateio_regra_socios_socio_id_uuid" CHECK("rateio_regra_socios"."socio_id" IS NULL OR (length("rateio_regra_socios"."socio_id") = 36 AND substr("rateio_regra_socios"."socio_id",9,1) = '-' AND substr("rateio_regra_socios"."socio_id",14,1) = '-' AND substr("rateio_regra_socios"."socio_id",19,1) = '-' AND substr("rateio_regra_socios"."socio_id",24,1) = '-' AND length(replace("rateio_regra_socios"."socio_id",'-','')) = 32 AND replace("rateio_regra_socios"."socio_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regra_socios_percentual_integer" CHECK("rateio_regra_socios"."percentual" IS NULL OR typeof("rateio_regra_socios"."percentual") = 'integer'),
	CONSTRAINT "rateio_regra_socios_percentual_range" CHECK("rateio_regra_socios"."percentual" IS NULL OR "rateio_regra_socios"."percentual" BETWEEN 0 AND 10000),
	CONSTRAINT "rateio_regra_socios_ordem_integer" CHECK("rateio_regra_socios"."ordem" IS NULL OR typeof("rateio_regra_socios"."ordem") = 'integer'),
	CONSTRAINT "rateio_regra_socios_percentual" CHECK("rateio_regra_socios"."percentual">0 AND "rateio_regra_socios"."percentual"<=10000),
	CONSTRAINT "rateio_regra_socios_ordem" CHECK("rateio_regra_socios"."ordem">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rateio_regra_socios_socio_uq` ON `rateio_regra_socios` (`regra_id`,`socio_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `rateio_regra_socios_ordem_uq` ON `rateio_regra_socios` (`regra_id`,`ordem`);--> statement-breakpoint
CREATE INDEX `rateio_regra_socios_socio_idx` ON `rateio_regra_socios` (`socio_id`,`regra_id`);--> statement-breakpoint
CREATE TABLE `rateio_regras` (
	`id` text(36) PRIMARY KEY DEFAULT (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random() % 4)+1,1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6)))) NOT NULL,
	`created_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_by` text(36),
	`updated_at` text(24) DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_by` text(36),
	`alvo_tipo` text NOT NULL,
	`imovel_id` text(36) NOT NULL,
	`unidade_id` text(36),
	`vigente_desde` text(7) NOT NULL,
	`vigente_ate` text(7),
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`updated_by`) REFERENCES `usuarios`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`imovel_id`) REFERENCES `imoveis`(`id`) ON UPDATE restrict ON DELETE restrict,
	FOREIGN KEY (`unidade_id`) REFERENCES `unidades`(`id`) ON UPDATE restrict ON DELETE restrict,
	CONSTRAINT "rateio_regras_id_text" CHECK("rateio_regras"."id" IS NULL OR (typeof("rateio_regras"."id") = 'text' AND length(trim("rateio_regras"."id")) > 0)),
	CONSTRAINT "rateio_regras_id_length" CHECK("rateio_regras"."id" IS NULL OR length("rateio_regras"."id") <= 36),
	CONSTRAINT "rateio_regras_id_uuid" CHECK("rateio_regras"."id" IS NULL OR (length("rateio_regras"."id") = 36 AND substr("rateio_regras"."id",9,1) = '-' AND substr("rateio_regras"."id",14,1) = '-' AND substr("rateio_regras"."id",19,1) = '-' AND substr("rateio_regras"."id",24,1) = '-' AND length(replace("rateio_regras"."id",'-','')) = 32 AND replace("rateio_regras"."id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regras_created_at_text" CHECK("rateio_regras"."created_at" IS NULL OR (typeof("rateio_regras"."created_at") = 'text' AND length(trim("rateio_regras"."created_at")) > 0)),
	CONSTRAINT "rateio_regras_created_at_length" CHECK("rateio_regras"."created_at" IS NULL OR length("rateio_regras"."created_at") <= 24),
	CONSTRAINT "rateio_regras_created_at_utc" CHECK("rateio_regras"."created_at" IS NULL OR (length("rateio_regras"."created_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regras"."created_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regras"."created_at", '+0 days') = "rateio_regras"."created_at")),
	CONSTRAINT "rateio_regras_created_by_text" CHECK("rateio_regras"."created_by" IS NULL OR (typeof("rateio_regras"."created_by") = 'text' AND length(trim("rateio_regras"."created_by")) > 0)),
	CONSTRAINT "rateio_regras_created_by_length" CHECK("rateio_regras"."created_by" IS NULL OR length("rateio_regras"."created_by") <= 36),
	CONSTRAINT "rateio_regras_created_by_uuid" CHECK("rateio_regras"."created_by" IS NULL OR (length("rateio_regras"."created_by") = 36 AND substr("rateio_regras"."created_by",9,1) = '-' AND substr("rateio_regras"."created_by",14,1) = '-' AND substr("rateio_regras"."created_by",19,1) = '-' AND substr("rateio_regras"."created_by",24,1) = '-' AND length(replace("rateio_regras"."created_by",'-','')) = 32 AND replace("rateio_regras"."created_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regras_updated_at_text" CHECK("rateio_regras"."updated_at" IS NULL OR (typeof("rateio_regras"."updated_at") = 'text' AND length(trim("rateio_regras"."updated_at")) > 0)),
	CONSTRAINT "rateio_regras_updated_at_length" CHECK("rateio_regras"."updated_at" IS NULL OR length("rateio_regras"."updated_at") <= 24),
	CONSTRAINT "rateio_regras_updated_at_utc" CHECK("rateio_regras"."updated_at" IS NULL OR (length("rateio_regras"."updated_at")=24 AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regras"."updated_at", '+0 days') IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', "rateio_regras"."updated_at", '+0 days') = "rateio_regras"."updated_at")),
	CONSTRAINT "rateio_regras_updated_by_text" CHECK("rateio_regras"."updated_by" IS NULL OR (typeof("rateio_regras"."updated_by") = 'text' AND length(trim("rateio_regras"."updated_by")) > 0)),
	CONSTRAINT "rateio_regras_updated_by_length" CHECK("rateio_regras"."updated_by" IS NULL OR length("rateio_regras"."updated_by") <= 36),
	CONSTRAINT "rateio_regras_updated_by_uuid" CHECK("rateio_regras"."updated_by" IS NULL OR (length("rateio_regras"."updated_by") = 36 AND substr("rateio_regras"."updated_by",9,1) = '-' AND substr("rateio_regras"."updated_by",14,1) = '-' AND substr("rateio_regras"."updated_by",19,1) = '-' AND substr("rateio_regras"."updated_by",24,1) = '-' AND length(replace("rateio_regras"."updated_by",'-','')) = 32 AND replace("rateio_regras"."updated_by",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regras_alvo_tipo_text" CHECK("rateio_regras"."alvo_tipo" IS NULL OR (typeof("rateio_regras"."alvo_tipo") = 'text' AND length(trim("rateio_regras"."alvo_tipo")) > 0)),
	CONSTRAINT "rateio_regras_alvo_tipo_domain" CHECK("rateio_regras"."alvo_tipo" IS NULL OR "rateio_regras"."alvo_tipo" IN ('imovel', 'unidade')),
	CONSTRAINT "rateio_regras_imovel_id_text" CHECK("rateio_regras"."imovel_id" IS NULL OR (typeof("rateio_regras"."imovel_id") = 'text' AND length(trim("rateio_regras"."imovel_id")) > 0)),
	CONSTRAINT "rateio_regras_imovel_id_length" CHECK("rateio_regras"."imovel_id" IS NULL OR length("rateio_regras"."imovel_id") <= 36),
	CONSTRAINT "rateio_regras_imovel_id_uuid" CHECK("rateio_regras"."imovel_id" IS NULL OR (length("rateio_regras"."imovel_id") = 36 AND substr("rateio_regras"."imovel_id",9,1) = '-' AND substr("rateio_regras"."imovel_id",14,1) = '-' AND substr("rateio_regras"."imovel_id",19,1) = '-' AND substr("rateio_regras"."imovel_id",24,1) = '-' AND length(replace("rateio_regras"."imovel_id",'-','')) = 32 AND replace("rateio_regras"."imovel_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regras_unidade_id_text" CHECK("rateio_regras"."unidade_id" IS NULL OR (typeof("rateio_regras"."unidade_id") = 'text' AND length(trim("rateio_regras"."unidade_id")) > 0)),
	CONSTRAINT "rateio_regras_unidade_id_length" CHECK("rateio_regras"."unidade_id" IS NULL OR length("rateio_regras"."unidade_id") <= 36),
	CONSTRAINT "rateio_regras_unidade_id_uuid" CHECK("rateio_regras"."unidade_id" IS NULL OR (length("rateio_regras"."unidade_id") = 36 AND substr("rateio_regras"."unidade_id",9,1) = '-' AND substr("rateio_regras"."unidade_id",14,1) = '-' AND substr("rateio_regras"."unidade_id",19,1) = '-' AND substr("rateio_regras"."unidade_id",24,1) = '-' AND length(replace("rateio_regras"."unidade_id",'-','')) = 32 AND replace("rateio_regras"."unidade_id",'-','') NOT GLOB '*[^0-9a-f]*')),
	CONSTRAINT "rateio_regras_vigente_desde_text" CHECK("rateio_regras"."vigente_desde" IS NULL OR (typeof("rateio_regras"."vigente_desde") = 'text' AND length(trim("rateio_regras"."vigente_desde")) > 0)),
	CONSTRAINT "rateio_regras_vigente_desde_length" CHECK("rateio_regras"."vigente_desde" IS NULL OR length("rateio_regras"."vigente_desde") <= 7),
	CONSTRAINT "rateio_regras_vigente_ate_text" CHECK("rateio_regras"."vigente_ate" IS NULL OR (typeof("rateio_regras"."vigente_ate") = 'text' AND length(trim("rateio_regras"."vigente_ate")) > 0)),
	CONSTRAINT "rateio_regras_vigente_ate_length" CHECK("rateio_regras"."vigente_ate" IS NULL OR length("rateio_regras"."vigente_ate") <= 7),
	CONSTRAINT "rateio_regras_alvo" CHECK(("rateio_regras"."alvo_tipo"='imovel' AND "rateio_regras"."unidade_id" IS NULL) OR ("rateio_regras"."alvo_tipo"='unidade' AND "rateio_regras"."unidade_id" IS NOT NULL)),
	CONSTRAINT "rateio_regras_competencia" CHECK("rateio_regras"."vigente_desde" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND CAST(substr("rateio_regras"."vigente_desde",6,2) AS INTEGER) BETWEEN 1 AND 12 AND ("rateio_regras"."vigente_ate" IS NULL OR ("rateio_regras"."vigente_ate" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND "rateio_regras"."vigente_ate">"rateio_regras"."vigente_desde")))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rateio_regras_imovel_periodo_uq` ON `rateio_regras` (`imovel_id`,`vigente_desde`) WHERE "rateio_regras"."alvo_tipo"='imovel';--> statement-breakpoint
CREATE UNIQUE INDEX `rateio_regras_unidade_periodo_uq` ON `rateio_regras` (`unidade_id`,`vigente_desde`) WHERE "rateio_regras"."alvo_tipo"='unidade';--> statement-breakpoint
CREATE INDEX `rateio_regras_vigencia_idx` ON `rateio_regras` (`imovel_id`,`unidade_id`,`vigente_desde`,`vigente_ate`);
--> statement-breakpoint
INSERT INTO despesa_classificacoes(created_at,created_by,updated_at,updated_by,despesa_id,imovel_id,unidade_id)
SELECT d.created_at,d.created_by,d.updated_at,d.updated_by,d.id,
  CASE WHEN lower(replace(trim(d.alocacao_tipo),'ó','o'))='imovel' THEN i.id ELSE u.imovel_id END,
  CASE WHEN lower(replace(trim(d.alocacao_tipo),'ó','o'))='unidade' THEN u.id ELSE NULL END
FROM despesas d
LEFT JOIN imoveis i ON lower(replace(trim(d.alocacao_tipo),'ó','o'))='imovel' AND (d.alocacao_referencia=i.id OR d.alocacao_referencia=i.codigo)
LEFT JOIN unidades u ON lower(replace(trim(d.alocacao_tipo),'ó','o'))='unidade' AND (d.alocacao_referencia=u.id OR d.alocacao_referencia=u.codigo)
WHERE (lower(replace(trim(d.alocacao_tipo),'ó','o'))='imovel' AND i.id IS NOT NULL)
   OR (lower(replace(trim(d.alocacao_tipo),'ó','o'))='unidade' AND u.id IS NOT NULL);
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_context_insert" BEFORE INSERT ON "despesa_classificacoes" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_author_insert" BEFORE INSERT ON "despesa_classificacoes" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_created_at" BEFORE INSERT ON "despesa_classificacoes" WHEN NEW.created_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'created_at deve registrar o instante da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_audit_insert" AFTER INSERT ON "despesa_classificacoes" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_classificacoes',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'despesa_id',NEW.despesa_id,'imovel_id',NEW.imovel_id,'unidade_id',NEW.unidade_id) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','despesa_classificacoes','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_context_update" BEFORE UPDATE ON "despesa_classificacoes" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_identity" BEFORE UPDATE ON "despesa_classificacoes" WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_author_update" BEFORE UPDATE ON "despesa_classificacoes" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_updated_at" BEFORE UPDATE ON "despesa_classificacoes" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_audit_update" AFTER UPDATE ON "despesa_classificacoes" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_classificacoes',NEW.id,'update',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'despesa_id',OLD.despesa_id,'imovel_id',OLD.imovel_id,'unidade_id',OLD.unidade_id),json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'despesa_id',NEW.despesa_id,'imovel_id',NEW.imovel_id,'unidade_id',NEW.unidade_id) FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_context_delete" BEFORE DELETE ON "despesa_classificacoes" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_classificacoes_audit_delete" AFTER DELETE ON "despesa_classificacoes" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_classificacoes',OLD.id,'delete',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'despesa_id',OLD.despesa_id,'imovel_id',OLD.imovel_id,'unidade_id',OLD.unidade_id),NULL FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_context_insert" BEFORE INSERT ON "rateio_regras" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_author_insert" BEFORE INSERT ON "rateio_regras" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_created_at" BEFORE INSERT ON "rateio_regras" WHEN NEW.created_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'created_at deve registrar o instante da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_audit_insert" AFTER INSERT ON "rateio_regras" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regras',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'alvo_tipo',NEW.alvo_tipo,'imovel_id',NEW.imovel_id,'unidade_id',NEW.unidade_id,'vigente_desde',NEW.vigente_desde,'vigente_ate',NEW.vigente_ate) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','rateio_regras','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_context_update" BEFORE UPDATE ON "rateio_regras" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_identity" BEFORE UPDATE ON "rateio_regras" WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_author_update" BEFORE UPDATE ON "rateio_regras" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_updated_at" BEFORE UPDATE ON "rateio_regras" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_audit_update" AFTER UPDATE ON "rateio_regras" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regras',NEW.id,'update',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'alvo_tipo',OLD.alvo_tipo,'imovel_id',OLD.imovel_id,'unidade_id',OLD.unidade_id,'vigente_desde',OLD.vigente_desde,'vigente_ate',OLD.vigente_ate),json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'alvo_tipo',NEW.alvo_tipo,'imovel_id',NEW.imovel_id,'unidade_id',NEW.unidade_id,'vigente_desde',NEW.vigente_desde,'vigente_ate',NEW.vigente_ate) FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_context_delete" BEFORE DELETE ON "rateio_regras" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regras_audit_delete" AFTER DELETE ON "rateio_regras" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regras',OLD.id,'delete',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'alvo_tipo',OLD.alvo_tipo,'imovel_id',OLD.imovel_id,'unidade_id',OLD.unidade_id,'vigente_desde',OLD.vigente_desde,'vigente_ate',OLD.vigente_ate),NULL FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_context_insert" BEFORE INSERT ON "rateio_regra_socios" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_author_insert" BEFORE INSERT ON "rateio_regra_socios" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_created_at" BEFORE INSERT ON "rateio_regra_socios" WHEN NEW.created_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'created_at deve registrar o instante da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_audit_insert" AFTER INSERT ON "rateio_regra_socios" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regra_socios',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'regra_id',NEW.regra_id,'socio_id',NEW.socio_id,'percentual',NEW.percentual,'ordem',NEW.ordem) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','rateio_regra_socios','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_context_update" BEFORE UPDATE ON "rateio_regra_socios" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_identity" BEFORE UPDATE ON "rateio_regra_socios" WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_author_update" BEFORE UPDATE ON "rateio_regra_socios" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_updated_at" BEFORE UPDATE ON "rateio_regra_socios" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_audit_update" AFTER UPDATE ON "rateio_regra_socios" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regra_socios',NEW.id,'update',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'regra_id',OLD.regra_id,'socio_id',OLD.socio_id,'percentual',OLD.percentual,'ordem',OLD.ordem),json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'regra_id',NEW.regra_id,'socio_id',NEW.socio_id,'percentual',NEW.percentual,'ordem',NEW.ordem) FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_context_delete" BEFORE DELETE ON "rateio_regra_socios" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "rateio_regra_socios_audit_delete" AFTER DELETE ON "rateio_regra_socios" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'rateio_regra_socios',OLD.id,'delete',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'regra_id',OLD.regra_id,'socio_id',OLD.socio_id,'percentual',OLD.percentual,'ordem',OLD.ordem),NULL FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_context_insert" BEFORE INSERT ON "despesa_rateio_unidades" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_author_insert" BEFORE INSERT ON "despesa_rateio_unidades" WHEN NEW.created_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_created_at" BEFORE INSERT ON "despesa_rateio_unidades" WHEN NEW.created_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'created_at deve registrar o instante da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_audit_insert" AFTER INSERT ON "despesa_rateio_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_rateio_unidades',NEW.id,'insert',motivo,NULL,json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'despesa_id',NEW.despesa_id,'unidade_id',NEW.unidade_id,'valor',NEW.valor) FROM __write_context WHERE id=1;
  UPDATE __write_context SET novos_registros=json_insert(novos_registros,'$[#]',json_object('tabela','despesa_rateio_unidades','id',NEW.id)) WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_context_update" BEFORE UPDATE ON "despesa_rateio_unidades" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_identity" BEFORE UPDATE ON "despesa_rateio_unidades" WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by BEGIN SELECT RAISE(ABORT, 'Identidade e autoria de criacao imutaveis'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_author_update" BEFORE UPDATE ON "despesa_rateio_unidades" WHEN NEW.updated_by IS NOT (SELECT ator_usuario_id FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Autoria deve corresponder ao contexto da transacao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_updated_at" BEFORE UPDATE ON "despesa_rateio_unidades" WHEN NEW.updated_at<OLD.updated_at OR NEW.updated_at<(SELECT iniciado_em FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'updated_at deve registrar o instante da alteracao'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_audit_update" AFTER UPDATE ON "despesa_rateio_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_rateio_unidades',NEW.id,'update',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'despesa_id',OLD.despesa_id,'unidade_id',OLD.unidade_id,'valor',OLD.valor),json_object('id',NEW.id,'created_at',NEW.created_at,'created_by',NEW.created_by,'updated_at',NEW.updated_at,'updated_by',NEW.updated_by,'despesa_id',NEW.despesa_id,'unidade_id',NEW.unidade_id,'valor',NEW.valor) FROM __write_context WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_context_delete" BEFORE DELETE ON "despesa_rateio_unidades" WHEN NOT EXISTS(SELECT 1 FROM __write_context WHERE id=1) BEGIN SELECT RAISE(ABORT, 'Escrita exige transacao com contexto de auditoria'); END;
--> statement-breakpoint
CREATE TRIGGER "despesa_rateio_unidades_audit_delete" AFTER DELETE ON "despesa_rateio_unidades" BEGIN
  INSERT INTO auditoria_eventos(ator_usuario_id,contexto_ator,entidade,registro_id,operacao,motivo,antes,depois)
  SELECT ator_usuario_id,contexto_ator,'despesa_rateio_unidades',OLD.id,'delete',motivo,json_object('id',OLD.id,'created_at',OLD.created_at,'created_by',OLD.created_by,'updated_at',OLD.updated_at,'updated_by',OLD.updated_by,'despesa_id',OLD.despesa_id,'unidade_id',OLD.unidade_id,'valor',OLD.valor),NULL FROM __write_context WHERE id=1;
END;

