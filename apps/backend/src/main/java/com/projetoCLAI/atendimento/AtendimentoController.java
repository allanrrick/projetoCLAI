package com.projetoCLAI.atendimento;

import com.projetoCLAI.aluno.Aluno;
import com.projetoCLAI.aluno.AlunoRepository;
import com.projetoCLAI.atendimento.atendimentoDTO.AtendimentoResponseDTO;
import com.projetoCLAI.atendimento.atendimentoDTO.AtualizarAtendimentoDTO;
import com.projetoCLAI.atendimento.atendimentoDTO.CadastroAtendimentoDTO;
import com.projetoCLAI.atendimento.atendimentoDTO.HistoricoAtendimentoDTO;
import com.projetoCLAI.auth.AuthController;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/atendimentos")
@RequiredArgsConstructor
public class AtendimentoController {

    private final AtendimentoRepository atendimentoRepository;
    private final AlunoRepository alunoRepository;
    private final FileStorageService fileStorageService;
    private final AtendimentoService atendimentoService;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<AtendimentoResponseDTO> registrarAtendimento(
            @ModelAttribute @Valid CadastroAtendimentoDTO dto,
            HttpServletRequest request) {
        if (!alunoRepository.existsByMatricula(dto.matricula())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado com a matrícula: " + dto.matricula());
        }

        Aluno aluno = alunoRepository.findByMatricula(dto.matricula());
        if (aluno == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado com a matrícula: " + dto.matricula());
        }

        String caminhoArquivo = fileStorageService.salvarFicheiro(dto.documento());

        HttpSession session = request.getSession(false);
        String profissional = session != null
                ? (String) session.getAttribute(AuthController.ATTR_USUARIO_NOME)
                : null;

        Atendimento atendimento = new Atendimento(
                dto.data().trim(),
                dto.hora().trim(),
                dto.observacoes().trim(),
                caminhoArquivo,
                aluno,
                profissional
        );
        Atendimento salvo = atendimentoRepository.save(atendimento);

        return ResponseEntity.status(HttpStatus.CREATED).body(new AtendimentoResponseDTO(salvo));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<AtendimentoResponseDTO> atualizarAtendimento(
            @PathVariable Long id,
            @ModelAttribute @Valid AtualizarAtendimentoDTO dto) {

        Atendimento atendimento = atendimentoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Atendimento não encontrado."));

        atendimento.setData(dto.data().trim());
        atendimento.setHora(dto.hora().trim());
        atendimento.setObservacoes(dto.observacoes().trim());

        if (Boolean.TRUE.equals(dto.removerDocumento())) {
            atendimento.setDocumentoUrl(null);
        } else if (dto.documento() != null && !dto.documento().isEmpty()) {
            String novoCaminho = fileStorageService.salvarFicheiro(dto.documento());
            atendimento.setDocumentoUrl(novoCaminho);
        }

        Atendimento atualizado = atendimentoRepository.save(atendimento);
        return ResponseEntity.ok(new AtendimentoResponseDTO(atualizado));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluirAtendimento(@PathVariable Long id) {
        Atendimento atendimento = atendimentoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Atendimento não encontrado."));
        atendimentoRepository.delete(atendimento);
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    public ResponseEntity<List<AtendimentoResponseDTO>> listarTodos() {
        List<AtendimentoResponseDTO> atendimentos = atendimentoRepository.findAll()
                .stream()
                .map(AtendimentoResponseDTO::new)
                .toList();
        return ResponseEntity.ok(atendimentos);
    }

    @GetMapping("/{matricula}")
    public ResponseEntity<?> listarPorMatricula(
            @PathVariable String matricula,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate inicio,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fim,
            @RequestParam(defaultValue = "desc") String ordem,
            @RequestParam(required = false) Integer page,
            @RequestParam(defaultValue = "20") int size) {
        if (!alunoRepository.existsByMatricula(matricula)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado com a matrícula: " + matricula);
        }

        if (page != null) {
            var pagina = atendimentoService.consultarPagina(matricula, q, inicio, fim, ordem, page, size);
            return ResponseEntity.ok(new PaginaHistorico(pagina.getContent(), pagina.getNumber(), pagina.getSize(),
                    pagina.getTotalElements(), pagina.isLast()));
        }
        List<HistoricoAtendimentoDTO> atendimentos = atendimentoService
                .consultarHistorico(matricula, q, inicio, fim, ordem);
        return ResponseEntity.ok(atendimentos);
    }

    public record PaginaHistorico(List<HistoricoAtendimentoDTO> content, int number, int size, long totalElements, boolean last) {}

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> tratarErro(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }

    @GetMapping("/documentos/{nomeFicheiro:.+}")
    public ResponseEntity<Resource> descarregarDocumento(@PathVariable String nomeFicheiro) {
        Resource recurso = fileStorageService.carregar(nomeFicheiro);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, org.springframework.http.ContentDisposition.attachment()
                        .filename(recurso.getFilename(), java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(recurso);
    }
}