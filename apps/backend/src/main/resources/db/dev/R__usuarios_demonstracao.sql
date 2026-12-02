-- Exclusivo do perfil dev. Credenciais públicas de demonstração.
INSERT INTO public.usuarios (nome, email, senha_hash, perfil, ativo, data_cadastro)
VALUES ('Profissional CLAI', 'coordenacao@clai.ifpb.edu.br', 'Y2xhaS1kZXYtc2VlZC12MDE=:57bN0qDA4QrAcVrEl3nAaFcY14dcOir89d1+rd1s7og=', 'PROFISSIONAL_CLAI', TRUE, CURRENT_DATE),
       ('Assistente Acadêmico', 'consulta@clai.ifpb.edu.br', 'Y2xhaS1kZXYtc2VlZC12MDE=:57bN0qDA4QrAcVrEl3nAaFcY14dcOir89d1+rd1s7og=', 'ASSISTENTE', TRUE, CURRENT_DATE)
ON CONFLICT (email) DO NOTHING;
