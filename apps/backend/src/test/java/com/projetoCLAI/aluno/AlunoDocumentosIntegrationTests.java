package com.projetoCLAI.aluno;

import com.projetoCLAI.auth.AuthController;
import com.projetoCLAI.support.BancoIntegrationTests;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AlunoDocumentosIntegrationTests extends BancoIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired jakarta.persistence.EntityManager entityManager;

    @Test void alteraMatriculaSemPerderPeiPeaOuAfinidades() throws Exception {
        jdbc.update("INSERT INTO alunos (matricula,nome,curso) VALUES ('VINC001','Estudante fictício','Informática')");
        long alunoId = jdbc.queryForObject("SELECT id_aluno FROM alunos WHERE matricula='VINC001'", Long.class);
        jdbc.update("INSERT INTO peis (aluno_matricula,periodo_letivo,historico) VALUES ('VINC001','2026.2','Histórico preservado')");
        long peiId = jdbc.queryForObject("SELECT id FROM peis WHERE aluno_matricula='VINC001'", Long.class);
        jdbc.update("INSERT INTO afinidades_pei (afinidade,pei_id) VALUES ('Leitura',?)", peiId);
        jdbc.update("""
                INSERT INTO peas (aluno_matricula,disciplina,periodo_letivo,docente,objetivos,conteudos,estrategias_ensino,avaliacao_adaptada)
                VALUES ('VINC001','Português','2026.2','Docente fictício','Objetivos','Conteúdo preservado','Estratégias','Avaliação')
                """);
        long peaId = jdbc.queryForObject("SELECT id FROM peas WHERE aluno_matricula='VINC001'", Long.class);
        var session = new MockHttpSession();
        session.setAttribute(AuthController.ATTR_USUARIO_ID, 1L);
        session.setAttribute(AuthController.ATTR_USUARIO_NOME, "Profissional fictício");
        session.setAttribute(AuthController.ATTR_USUARIO_EMAIL, "profissional@example.com");
        session.setAttribute(AuthController.ATTR_USUARIO_PERFIL, "PROFISSIONAL_CLAI");
        session.setAttribute(AuthController.ATTR_CSRF_TOKEN, "csrf-teste");
        mvc.perform(put("/alunos/{id}", alunoId).session(session)
                .header(AuthController.CSRF_HEADER_NAME, "csrf-teste").contentType("application/json")
                .content("""
                        {"matricula":"VINC002","nome":"Estudante fictício","curso":"Informática","email":null,"ativo":true}
                        """))
                .andExpect(status().isOk());
        entityManager.flush();
        assertEquals("VINC002", jdbc.queryForObject("SELECT matricula FROM alunos WHERE id_aluno=?", String.class, alunoId));
        assertEquals("VINC002", jdbc.queryForObject("SELECT aluno_matricula FROM peis WHERE id=?", String.class, peiId));
        assertEquals("VINC002", jdbc.queryForObject("SELECT aluno_matricula FROM peas WHERE id=?", String.class, peaId));
        assertEquals("Histórico preservado", jdbc.queryForObject("SELECT historico FROM peis WHERE id=?", String.class, peiId));
        assertEquals("Conteúdo preservado", jdbc.queryForObject("SELECT conteudos FROM peas WHERE id=?", String.class, peaId));
        assertEquals("Leitura", jdbc.queryForObject("SELECT afinidade FROM afinidades_pei WHERE pei_id=?", String.class, peiId));
    }
}
