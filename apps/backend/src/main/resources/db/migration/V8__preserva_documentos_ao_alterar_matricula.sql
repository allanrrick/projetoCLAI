-- A matrícula é editável no cadastro; os documentos continuam vinculados ao mesmo aluno.
ALTER TABLE public.peis DROP CONSTRAINT fk_pei_aluno;
ALTER TABLE public.peis ADD CONSTRAINT fk_pei_aluno
    FOREIGN KEY (aluno_matricula) REFERENCES public.alunos(matricula)
    ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE public.peas DROP CONSTRAINT fk_pea_aluno;
ALTER TABLE public.peas ADD CONSTRAINT fk_pea_aluno
    FOREIGN KEY (aluno_matricula) REFERENCES public.alunos(matricula)
    ON UPDATE CASCADE ON DELETE CASCADE;
