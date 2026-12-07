-- O e-mail é sempre gravado em minúsculas e sem espaços pelo domínio; a restrição impede furar essa regra.
ALTER TABLE "acesso"."conta_portal" ADD CONSTRAINT "conta_portal_email_minusculo" CHECK ("email" = lower("email") AND "email" ~ '^[^[:space:]]+$');

-- Conta ATIVA só existe com a identidade do portal vinculada no primeiro login.
ALTER TABLE "acesso"."conta_portal" ADD CONSTRAINT "conta_portal_ativa_com_identidade" CHECK ("estado" <> 'ATIVA' OR "idExterno" IS NOT NULL);
