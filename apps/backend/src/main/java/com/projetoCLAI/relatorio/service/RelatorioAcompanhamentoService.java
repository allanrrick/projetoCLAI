package com.projetoCLAI.relatorio.service;

import com.projetoCLAI.aluno.Aluno;
import com.projetoCLAI.aluno.AlunoRepository;
import com.projetoCLAI.relatorio.RelatorioAcompanhamento;
import com.projetoCLAI.relatorio.RelatorioAspecto;
import com.projetoCLAI.relatorio.RelatorioHabilidade;
import com.projetoCLAI.relatorio.dto.CriarRelatorioDTO;
import com.projetoCLAI.relatorio.dto.RelatorioAspectoDTO;
import com.projetoCLAI.relatorio.dto.RelatorioHabilidadeDTO;
import com.projetoCLAI.relatorio.repository.RelatorioAcompanhamentoRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class RelatorioAcompanhamentoService {

    private final AlunoRepository alunoRepository;
    private final RelatorioAcompanhamentoRepository relatorioRepository;

    public RelatorioAcompanhamentoService(
            AlunoRepository alunoRepository,
            RelatorioAcompanhamentoRepository relatorioRepository) {
        this.alunoRepository = alunoRepository;
        this.relatorioRepository = relatorioRepository;
    }

    @Transactional
    public RelatorioAcompanhamento cadastrar(CriarRelatorioDTO dto) {
        Aluno aluno = alunoRepository.findById(dto.alunoId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado."));

        RelatorioAcompanhamento relatorio = new RelatorioAcompanhamento();
        relatorio.setAluno(aluno);
        preencherCampos(relatorio, dto);

        RelatorioAcompanhamento salvo = relatorioRepository.save(relatorio);
        carregarRelacionamentos(salvo);
        return salvo;
    }

    @Transactional
    public RelatorioAcompanhamento atualizar(Long id, CriarRelatorioDTO dto) {
        RelatorioAcompanhamento relatorio = relatorioRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relatório não encontrado."));

        Aluno aluno = alunoRepository.findById(dto.alunoId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno não encontrado."));

        relatorio.setAluno(aluno);
        preencherCampos(relatorio, dto);

        RelatorioAcompanhamento atualizado = relatorioRepository.save(relatorio);
        carregarRelacionamentos(atualizado);
        return atualizado;
    }

    @Transactional
    public void excluir(Long id) {
        RelatorioAcompanhamento relatorio = relatorioRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relatório não encontrado."));
        relatorioRepository.delete(relatorio);
    }

    @Transactional
    public void excluirDocumento(Long relatorioId, Long documentoId) {
        RelatorioAcompanhamento relatorio = relatorioRepository.findById(relatorioId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relatório não encontrado."));

        boolean removido = relatorio.getDocumentos().removeIf(doc -> doc.getId().equals(documentoId));
        if (!removido) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Anexo não encontrado neste relatório.");
        }
        relatorioRepository.save(relatorio);
    }

    @Transactional(readOnly = true)
    public List<RelatorioAcompanhamento> listarTodos() {
        var items = relatorioRepository.findAll();
        items.forEach(this::carregarRelacionamentos);
        return items;
    }

    @Transactional(readOnly = true)
    public RelatorioAcompanhamento buscarPorId(Long id) {
        var relatorio = relatorioRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relatório não encontrado."));
        carregarRelacionamentos(relatorio);
        return relatorio;
    }

    private void preencherCampos(RelatorioAcompanhamento relatorio, CriarRelatorioDTO dto) {
        relatorio.setPeriodoLetivo(dto.periodoLetivo());
        relatorio.setComponenteCurricular(dto.componenteCurricular());
        relatorio.setDocente(dto.docente());

        relatorio.setComentarioRelacionamento(dto.comentarioRelacionamento());
        relatorio.setComentarioCognitivo(dto.comentarioCognitivo());
        relatorio.setComentarioSocioemocional(dto.comentarioSocioemocional());

        relatorio.setAvancosGerais(dto.avancosGerais());
        relatorio.setRelatoDificuldades(dto.relatoDificuldades());
        relatorio.setFatoresExternos(dto.fatoresExternos());

        relatorio.setParecer(dto.parecer());
        relatorio.setDataRelatorio(dto.dataRelatorio());

        relatorio.getAspectos().clear();
        if (dto.aspectos() != null) {
            for (RelatorioAspectoDTO aspectoDTO : dto.aspectos()) {
                RelatorioAspecto aspecto = new RelatorioAspecto();
                aspecto.setRelatorio(relatorio);
                aspecto.setGrupo(aspectoDTO.grupo());
                aspecto.setOpcao(aspectoDTO.opcao());
                aspecto.setDescricaoOutros(aspectoDTO.descricaoOutros());
                relatorio.getAspectos().add(aspecto);
            }
        }

        relatorio.getHabilidades().clear();
        if (dto.habilidades() != null) {
            for (RelatorioHabilidadeDTO habilidadeDTO : dto.habilidades()) {
                RelatorioHabilidade habilidade = new RelatorioHabilidade();
                habilidade.setRelatorio(relatorio);
                habilidade.setOrdem(habilidadeDTO.ordem());
                habilidade.setHabilidadeDesenvolvida(habilidadeDTO.habilidadeDesenvolvida());
                habilidade.setNivelAprendizado(habilidadeDTO.nivelAprendizado());
                habilidade.setObservacoes(habilidadeDTO.observacoes());
                relatorio.getHabilidades().add(habilidade);
            }
        }
    }

    private void carregarRelacionamentos(RelatorioAcompanhamento item) {
        item.getAspectos().size();
        item.getHabilidades().size();
        item.getDocumentos().size();
    }
}