package com.projetoCLAI.documento;

import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/documentos")
@RequiredArgsConstructor
public class DocumentosController {
    private final DocumentosService documentos;

    @GetMapping("/aluno/{id}")
    public DocumentosService.PerfilAluno perfil(@PathVariable Long id) { return documentos.perfil(id); }

    @GetMapping(value = "/{tipo}/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(@PathVariable String tipo, @PathVariable Long id) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("clai-" + tipo + "-" + id + ".pdf").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(documentos.exportar(tipo, id));
    }
}
