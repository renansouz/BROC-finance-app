-- Em Postgres gerenciado (Neon), o dono do banco não é superusuário. Quem cria um
-- papel recebe só a opção ADMIN; para o app trocar para broc_app (SET ROLE) a
-- concessão precisa dizer SET TRUE.
GRANT broc_app TO CURRENT_USER WITH SET TRUE;
