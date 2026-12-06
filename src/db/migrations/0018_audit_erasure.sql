-- O log de auditoria é só de inserção, de propósito. A LGPD pede apagar os dados de quem
-- exclui a conta, então há uma única exceção: alterar ou apagar linhas só vale dentro da
-- transação de exclusão de conta, que liga app.erasure por conta própria (set_config com
-- local = true, some no fim da transação). Quem não é dono do banco continua sem
-- permissão de UPDATE/DELETE no log (a concessão não muda), e TRUNCATE continua barrado.
CREATE OR REPLACE FUNCTION public.audit_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND current_setting('app.erasure', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log só aceita INSERT' USING ERRCODE = 'restrict_violation';
END
$fn$;
