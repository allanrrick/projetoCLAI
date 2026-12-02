package com.projetoCLAI.atendimento;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

@Repository
public interface AtendimentoRepository extends JpaRepository<Atendimento, Long>, JpaSpecificationExecutor<Atendimento> {
    long countByAlunoIdAluno(Long idAluno);
    List<Atendimento> findByAlunoIdAlunoAndDocumentoUrlIsNotNull(Long idAluno);
    List<Atendimento> findByAlunoMatricula(String matricula);
	List<Atendimento> findByAlunoMatriculaOrderByDataDescHoraDesc(String matricula);
}
