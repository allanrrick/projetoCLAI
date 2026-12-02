package com.projetoCLAI.relatorio.repository;

import com.projetoCLAI.relatorio.RelatorioAcompanhamento;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RelatorioAcompanhamentoRepository
        extends JpaRepository<RelatorioAcompanhamento, Long> {
    java.util.List<RelatorioAcompanhamento> findByAluno_IdAlunoOrderByDataRelatorioDescIdDesc(Long idAluno);
}
