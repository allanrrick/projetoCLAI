package com.projetoCLAI.atendimento.atendimentoDTO;

import jakarta.validation.constraints.NotBlank;
import org.springframework.web.multipart.MultipartFile;

public record AtualizarAtendimentoDTO(
        @NotBlank(message = "A data é obrigatória.") String data,
        @NotBlank(message = "A hora é obrigatória.") String hora,
        @NotBlank(message = "As observações são obrigatórias.") String observacoes,
        MultipartFile documento,
        Boolean removerDocumento
) {}