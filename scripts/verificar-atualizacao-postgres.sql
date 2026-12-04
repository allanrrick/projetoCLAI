-- Diagnóstico somente de leitura, para um banco já gerenciado pelo Flyway (V1+).
BEGIN TRANSACTION READ ONLY;

SELECT version, description, success
FROM public.flyway_schema_history
ORDER BY installed_rank;

-- A V7 converte os campos para DATE/TIME. Resolva com a equipe os registros retornados
-- antes de atualizar uma estrutura V6. Nenhum valor é convertido ou descartado aqui.
SELECT id_atendimento, data, hora
FROM public.atendimentos
WHERE NOT pg_input_is_valid(data::text, 'date')
   OR NOT pg_input_is_valid(hora::text, 'time without time zone')
ORDER BY id_atendimento;

COMMIT;
