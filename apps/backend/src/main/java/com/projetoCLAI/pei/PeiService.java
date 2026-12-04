package com.projetoCLAI.pei;

import com.projetoCLAI.aluno.Aluno;
import com.projetoCLAI.aluno.AlunoRepository;
import com.projetoCLAI.pei.DTO.CadastrarPeiDTO;
import com.projetoCLAI.pei.repository.PeiRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@Service
public class PeiService {

    private final PeiRepository peiRepository;
    private final AlunoRepository alunoRepository;

    public PeiService(PeiRepository peiRepository, AlunoRepository alunoRepository) {
        this.peiRepository = peiRepository;
        this.alunoRepository = alunoRepository;
    }

    @Transactional
    public Long cadastrar(CadastrarPeiDTO dto, String matricula) {
        Aluno aluno = alunoRepository.findByMatricula(matricula);

        if (aluno == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado");
        }

        Pei pei = new Pei();
        pei.setAluno(aluno);
        pei.setDataCriacao(LocalDate.now());
        preencherCampos(pei, dto);

        Pei salvo = peiRepository.save(pei);
        return salvo.getId();
    }

    @Transactional
    public Pei atualizar(Long id, CadastrarPeiDTO dto, String matricula) {
        Pei pei = peiRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEI não encontrado"));

        if (!pei.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEI informado não pertence a este aluno");
        }

        preencherCampos(pei, dto);
        return peiRepository.save(pei);
    }

    @Transactional
    public void excluir(Long id, String matricula) {
        Pei pei = peiRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEI não encontrado"));

        if (!pei.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEI informado não pertence a este aluno");
        }

        peiRepository.delete(pei);
    }

    @Transactional
    public List<Pei> buscar(String matricula) {
        return peiRepository.findByAluno_Matricula(matricula);
    }

    @Transactional
    public Pei buscarPorId(Long id, String matricula) {
        Pei pei = peiRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "PEI não encontrado"));

        if (!pei.getAlunoMatricula().equals(matricula)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O PEI informado não pertence a este aluno");
        }

        return pei;
    }

    private void preencherCampos(Pei pei, CadastrarPeiDTO dto) {
        pei.setDificuldades(dto.dificuldades().trim());
        pei.setHistorico(dto.historico().trim());
        pei.setNecessidadesEspecificas(dto.necessidades().trim());
        pei.setPeriodoLetivo(dto.periodoLetivo().trim());
        pei.setPropostasAdaptacao(dto.propostas().trim());

        pei.getAfinidades().clear();
        if (dto.afinidades() != null && !dto.afinidades().isEmpty()) {
            List<Afinidades> listaAfinidades = dto.afinidades().stream().map(itemDTO -> {
                Afinidades af = new Afinidades();
                af.setAfinidade(itemDTO.afinidade().trim());
                af.setPei(pei);
                return af;
            }).toList();

            pei.getAfinidades().addAll(listaAfinidades);
        }
    }
}