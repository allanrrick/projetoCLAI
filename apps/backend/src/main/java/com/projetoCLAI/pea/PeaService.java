package com.projetoCLAI.pea;

import com.projetoCLAI.aluno.Aluno;
import com.projetoCLAI.aluno.AlunoRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@Service
public class PeaService {

    private final PeaRepository peaRepository;
    private final AlunoRepository alunoRepository;

    public PeaService(PeaRepository peaRepository, AlunoRepository alunoRepository) {
        this.peaRepository = peaRepository;
        this.alunoRepository = alunoRepository;
    }

    @Transactional
    public Pea cadastrar(CadastrarPeaDTO dto, String matricula) {
        Aluno aluno = alunoRepository.findByMatricula(matricula);
        if (aluno == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado");
        }

        Pea pea = new Pea();
        pea.setAluno(aluno);
        pea.setDataCriacao(LocalDate.now());
        preencherCampos(pea, dto);

        return peaRepository.save(pea);
    }

    @Transactional
    public Pea atualizar(Long id, CadastrarPeaDTO dto, String matricula) {
        Pea pea = peaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEA não encontrado"));

        if (!pea.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEA informado não pertence a este aluno");
        }

        preencherCampos(pea, dto);
        return peaRepository.save(pea);
    }

    @Transactional
    public void excluir(Long id, String matricula) {
        Pea pea = peaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEA não encontrado"));

        if (!pea.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEA informado não pertence a este aluno");
        }

        peaRepository.delete(pea);
    }

    @Transactional
    public List<Pea> buscar(String matricula, String disciplina) {
        if (disciplina != null && !disciplina.isBlank()) {
            return peaRepository
                    .findByAluno_MatriculaAndDisciplinaContainingIgnoreCaseOrderByDataCriacaoDescIdDesc(
                            matricula,
                            disciplina.trim()
                    );
        }
        return peaRepository.findByAluno_MatriculaOrderByDataCriacaoDescIdDesc(matricula);
    }

    @Transactional
    public Pea buscarPorId(Long id, String matricula) {
        Pea pea = peaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEA não encontrado"));

        if (!pea.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEA informado não pertence a este aluno");
        }

        return pea;
    }

    private void preencherCampos(Pea pea, CadastrarPeaDTO dto) {
        pea.setDisciplina(dto.disciplina().trim());
        pea.setPeriodoLetivo(dto.periodoLetivo().trim());
        pea.setDocente(dto.docente().trim());
        pea.setObjetivos(dto.objetivos().trim());
        pea.setConteudos(dto.conteudos().trim());
        pea.setEstrategiasEnsino(dto.estrategiasEnsino().trim());
        pea.setAvaliacaoAdaptada(dto.avaliacaoAdaptada().trim());
    }
}