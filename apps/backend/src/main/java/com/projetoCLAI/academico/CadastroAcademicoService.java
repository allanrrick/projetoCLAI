package com.projetoCLAI.academico;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class CadastroAcademicoService {

    private final CursoRepository cursoRepository;
    private final DisciplinaRepository disciplinaRepository;

    public CadastroAcademicoService(CursoRepository cursoRepository, DisciplinaRepository disciplinaRepository) {
        this.cursoRepository = cursoRepository;
        this.disciplinaRepository = disciplinaRepository;
    }

    @Transactional(readOnly = true)
    public List<Curso> listarCursos() {
        return cursoRepository.findAllByOrderByNomeAsc();
    }

    @Transactional
    public Curso cadastrarCurso(String nome) {
        Curso curso = new Curso();
        curso.setNome(nome);
        if (cursoRepository.existsByNomeNormalizado(curso.getNomeNormalizado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe um curso com este nome.");
        }
        try {
            return cursoRepository.saveAndFlush(curso);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe um curso com este nome.", e);
        }
    }

    @Transactional
    public Curso atualizarCurso(Long id, String nome) {
        Curso curso = cursoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Curso não encontrado."));

        Curso temp = new Curso();
        temp.setNome(nome);

        if (!curso.getNomeNormalizado().equals(temp.getNomeNormalizado())
                && cursoRepository.existsByNomeNormalizado(temp.getNomeNormalizado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe outro curso com este nome.");
        }

        curso.setNome(nome);
        try {
            return cursoRepository.saveAndFlush(curso);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe outro curso com este nome.", e);
        }
    }

    @Transactional
    public void excluirCurso(Long id) {
        Curso curso = cursoRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Curso não encontrado."));
        try {
            cursoRepository.delete(curso);
            cursoRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Não é possível excluir um curso vinculado a registros existentes.", e);
        }
    }

    @Transactional(readOnly = true)
    public List<Disciplina> listarDisciplinas() {
        return disciplinaRepository.findAllByOrderByNomeAsc();
    }

    @Transactional
    public Disciplina cadastrarDisciplina(String nome) {
        Disciplina disciplina = new Disciplina();
        disciplina.setNome(nome);
        if (disciplinaRepository.existsByNomeNormalizado(disciplina.getNomeNormalizado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe uma disciplina com este nome.");
        }
        try {
            return disciplinaRepository.saveAndFlush(disciplina);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe uma disciplina com este nome.", e);
        }
    }

    @Transactional
    public Disciplina atualizarDisciplina(Long id, String nome) {
        Disciplina disciplina = disciplinaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Disciplina não encontrada."));

        Disciplina temp = new Disciplina();
        temp.setNome(nome);

        if (!disciplina.getNomeNormalizado().equals(temp.getNomeNormalizado())
                && disciplinaRepository.existsByNomeNormalizado(temp.getNomeNormalizado())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe outra disciplina com este nome.");
        }

        disciplina.setNome(nome);
        try {
            return disciplinaRepository.saveAndFlush(disciplina);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe outra disciplina com este nome.", e);
        }
    }

    @Transactional
    public void excluirDisciplina(Long id) {
        Disciplina disciplina = disciplinaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Disciplina não encontrada."));
        try {
            disciplinaRepository.delete(disciplina);
            disciplinaRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Não é possível excluir uma disciplina vinculada a registros existentes.", e);
        }
    }
}
