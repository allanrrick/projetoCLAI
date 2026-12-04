package com.projetoCLAI.atendimento;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.projetoCLAI.aluno.Aluno;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(name = "atendimentos")
public class Atendimento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idAtendimento;

    @Column(nullable = false)
    private LocalDate data;

    @Column(nullable = false)
    private LocalTime hora;

    @Column(columnDefinition = "TEXT")
    private String observacoes;

    private String documentoUrl;

    private String profissional;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String busca;

    @PrePersist
    @PreUpdate
    void atualizarBusca() {
        busca = AtendimentoService.normalizar(observacoes) + " "
                + AtendimentoService.normalizar(getProfissional()) + " "
                + AtendimentoService.normalizar(AtendimentoService.nomeDocumento(documentoUrl));
    }


    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "aluno_id", nullable = false)
    @JsonIgnore
    private Aluno aluno;

    public Atendimento() {
    }

    public Atendimento(String data, String hora, String observacoes, String documentoUrl, Aluno aluno) {
        this(data, hora, observacoes, documentoUrl, aluno, "Profissional CLAI");
    }

    public Atendimento(String data, String hora, String observacoes, String documentoUrl, Aluno aluno, String profissional) {
        this.data = LocalDate.parse(data.trim());
        this.hora = LocalTime.parse(hora.trim());
        this.observacoes = observacoes;
        this.documentoUrl = documentoUrl;
        this.aluno = aluno;
        this.profissional = (profissional == null || profissional.isBlank()) ? "Profissional CLAI" : profissional;
    }

    // Getters e Setters
    public Long getId() {
        return idAtendimento;
    }

    public String getData() {
        return data == null ? null : data.toString();
    }

    public void setData(String data) {
        this.data = LocalDate.parse(data.trim());
    }

    public String getHora() {
        return hora == null ? null : hora.toString();
    }

    public void setHora(String hora) {
        this.hora = LocalTime.parse(hora.trim());
    }

    public String getObservacoes() {
        return observacoes;
    }

    public void setObservacoes(String observacoes) {
        this.observacoes = observacoes;
    }

    public String getDocumentoUrl() {
        return documentoUrl;
    }

    public void setDocumentoUrl(String documentoUrl) {
        this.documentoUrl = documentoUrl;
    }

    public String getProfissional() {
        return (profissional == null || profissional.isBlank()) ? "Profissional CLAI" : profissional;
    }

    public void setProfissional(String profissional) {
        this.profissional = profissional;
    }

    public Aluno getAluno() {
        return aluno;
    }

    public void setAluno(Aluno aluno) {
        this.aluno = aluno;
    }
}