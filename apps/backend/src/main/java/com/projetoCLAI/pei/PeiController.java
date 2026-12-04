package com.projetoCLAI.pei;

import com.projetoCLAI.pei.DTO.CadastrarPeiDTO;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/aluno/{matricula}/pei")
public class PeiController {

    private final PeiService peiService;

    public PeiController(PeiService peiService) {
        this.peiService = peiService;
    }

    @PostMapping
    public ResponseEntity<?> cadastrar(
            @RequestBody @Valid CadastrarPeiDTO dto,
            BindingResult result,
            @PathVariable String matricula) {
        if (result.hasErrors()) {
            String msgErro = result.getFieldErrors().get(0).getDefaultMessage();
            return ResponseEntity.badRequest().body(Map.of("Erro", msgErro));
        }
        Long idCriado = peiService.cadastrar(dto, matricula);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("id", idCriado, "mensagem", "Pei " + idCriado + " criado com sucesso"));
    }

    @GetMapping
    public ResponseEntity<List<Pei>> buscar(@PathVariable String matricula) {
        return ResponseEntity.ok(peiService.buscar(matricula));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Pei> buscarPorId(
            @PathVariable String matricula,
            @PathVariable Long id) {
        return ResponseEntity.ok(peiService.buscarPorId(id, matricula));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> atualizar(
            @PathVariable String matricula,
            @PathVariable Long id,
            @RequestBody @Valid CadastrarPeiDTO dto,
            BindingResult result) {
        if (result.hasErrors()) {
            String msgErro = result.getFieldErrors().get(0).getDefaultMessage();
            return ResponseEntity.badRequest().body(Map.of("Erro", msgErro));
        }
        Pei atualizado = peiService.atualizar(id, dto, matricula);
        return ResponseEntity.ok(atualizado);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluir(
            @PathVariable String matricula,
            @PathVariable Long id) {
        peiService.excluir(id, matricula);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> tratarErro(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }
}