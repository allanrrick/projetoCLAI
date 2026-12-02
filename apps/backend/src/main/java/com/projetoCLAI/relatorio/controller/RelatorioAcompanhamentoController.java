package com.projetoCLAI.relatorio.controller;

import com.projetoCLAI.relatorio.RelatorioAcompanhamento;
import com.projetoCLAI.relatorio.dto.CriarRelatorioDTO;
import com.projetoCLAI.relatorio.service.RelatorioAcompanhamentoService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/relatorios")
public class RelatorioAcompanhamentoController {

    private final RelatorioAcompanhamentoService relatorioService;
    private final com.projetoCLAI.relatorio.service.RelatorioDocumentoService documentos;
    private final com.projetoCLAI.atendimento.FileStorageService storage;

    public RelatorioAcompanhamentoController(
            RelatorioAcompanhamentoService relatorioService,
            com.projetoCLAI.relatorio.service.RelatorioDocumentoService documentos,
            com.projetoCLAI.atendimento.FileStorageService storage) {
        this.relatorioService = relatorioService;
        this.documentos = documentos;
        this.storage = storage;
    }

    @PostMapping
    public ResponseEntity<RelatorioAcompanhamento> cadastrar(
            @Valid @RequestBody CriarRelatorioDTO dto) {
        RelatorioAcompanhamento relatorio = relatorioService.cadastrar(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(relatorio);
    }

    @GetMapping
    public ResponseEntity<List<RelatorioAcompanhamento>> listarTodos() {
        return ResponseEntity.ok(relatorioService.listarTodos());
    }

    @GetMapping("/{id}")
    public ResponseEntity<RelatorioAcompanhamento> buscarPorId(@PathVariable Long id) {
        return ResponseEntity.ok(relatorioService.buscarPorId(id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<RelatorioAcompanhamento> atualizar(
            @PathVariable Long id,
            @Valid @RequestBody CriarRelatorioDTO dto) {
        return ResponseEntity.ok(relatorioService.atualizar(id, dto));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluir(@PathVariable Long id) {
        relatorioService.excluir(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/{id}/documentos", consumes = "multipart/form-data")
    public ResponseEntity<?> anexar(
            @PathVariable Long id,
            @RequestParam("documentos") List<org.springframework.web.multipart.MultipartFile> arquivos) {
        return ResponseEntity.status(HttpStatus.CREATED).body(documentos.anexar(id, arquivos));
    }

    @GetMapping("/{id}/documentos/{documentoId}")
    public ResponseEntity<org.springframework.core.io.Resource> baixar(
            @PathVariable Long id,
            @PathVariable Long documentoId) {
        var documento = documentos.buscar(id, documentoId);
        return ResponseEntity.ok()
                .contentType(org.springframework.http.MediaType.parseMediaType(documento.getTipo()))
                .header("Content-Disposition", org.springframework.http.ContentDisposition.attachment()
                        .filename(documento.getNome(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(storage.carregar(documento.getArquivo()));
    }

    @DeleteMapping("/{id}/documentos/{documentoId}")
    public ResponseEntity<Void> excluirDocumento(
            @PathVariable Long id,
            @PathVariable Long documentoId) {
        relatorioService.excluirDocumento(id, documentoId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> tratarErro(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }
}