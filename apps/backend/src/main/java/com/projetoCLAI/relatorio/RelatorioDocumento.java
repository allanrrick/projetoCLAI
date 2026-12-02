package com.projetoCLAI.relatorio;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Table(name = "relatorio_documentos")
@Getter
@Setter
public class RelatorioDocumento {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "relatorio_id", nullable = false)
    @JsonIgnore
    private RelatorioAcompanhamento relatorio;
    @Column(nullable = false) private String nome;
    @JsonIgnore @Column(nullable = false, unique = true, length = 300) private String arquivo;
    @Column(nullable = false, length = 100) private String tipo;
    @Column(nullable = false) private long tamanho;
    @Column(name = "criado_em", nullable = false) private LocalDateTime criadoEm = LocalDateTime.now();

    public String getUrl() { return "/relatorios/" + relatorio.getId() + "/documentos/" + id; }
}
