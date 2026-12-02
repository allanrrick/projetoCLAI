package com.projetoCLAI.relatorio.repository;

import com.projetoCLAI.relatorio.RelatorioDocumento;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface RelatorioDocumentoRepository extends JpaRepository<RelatorioDocumento, Long> {
    Optional<RelatorioDocumento> findByIdAndRelatorioId(Long id, Long relatorioId);
}
