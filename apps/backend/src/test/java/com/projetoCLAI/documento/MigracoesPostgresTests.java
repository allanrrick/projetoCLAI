package com.projetoCLAI.documento;

import com.projetoCLAI.support.PostgresDeTeste;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfSystemProperty(named = "clai.tests.postgres", matches = "true")
class MigracoesPostgresTests {
    private static final String TEXTO_LONGO = "Inclusão, comunicação e apoio pedagógico. ".repeat(100);

    @Test void criaBancoVazioSemUsuariosDeDemonstracao() throws Exception {
        try (var banco = new PostgresDeTeste()) {
            var flyway = banco.flyway(null);
            assertEquals(8, flyway.migrate().migrationsExecuted);
            flyway.validate();
            assertEquals("8", flyway.info().current().getVersion().toString());
            try (var connection = banco.conectar()) {
                for (String tabela : new String[]{"alunos", "atendimentos", "usuarios", "cursos", "disciplinas",
                        "peis", "afinidades_pei", "peas", "planos_acao", "relatorios_acompanhamento",
                        "relatorio_aspectos", "relatorio_habilidades", "relatorio_documentos"}) {
                    assertEquals(0, numero(connection, "SELECT count(*) FROM public." + tabela), tabela);
                }
                assertEquals("date", tipo(connection, "atendimentos", "data"));
                assertEquals("time without time zone", tipo(connection, "atendimentos", "hora"));
                assertEquals("text", tipo(connection, "peis", "historico"));
                assertEquals(50, numero(connection, "SELECT character_maximum_length FROM information_schema.columns WHERE table_name='peis' AND column_name='periodo_letivo'"));
                assertEquals(1, numero(connection, "SELECT count(*) FROM pg_indexes WHERE schemaname='public' AND indexname='idx_atendimentos_historico'"));
            }
            assertEquals(0, flyway.migrate().migrationsExecuted);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"6", "7"})
    void atualizaEstruturaAnteriorSemPerderDados(String versao) throws Exception {
        try (var banco = new PostgresDeTeste()) {
            banco.flyway(versao).migrate();
            Map<String, Integer> checksumsAntes;
            try (var connection = banco.conectar()) {
                inserirRegistros(connection, Integer.parseInt(versao));
                checksumsAntes = checksums(connection);
                String tabelaAluno = versao.equals("6") ? "aluno" : "alunos";
                assertViolacao(connection, "23503", "UPDATE public." + tabelaAluno + " SET matricula='MIG002' WHERE matricula='MIG001'");
            }
            var flyway = banco.flyway(null);
            assertEquals(8 - Integer.parseInt(versao), flyway.migrate().migrationsExecuted);
            flyway.validate();
            try (var connection = banco.conectar()) {
                for (var entry : checksumsAntes.entrySet()) assertEquals(entry.getValue(), checksums(connection).get(entry.getKey()));
                assertEquals("Ana Inclusão", texto(connection, "SELECT nome FROM public.alunos WHERE matricula='MIG001'"));
                assertEquals("hash-ficticio", texto(connection, "SELECT senha_hash FROM public.usuarios WHERE email='qa@example.com'"));
                assertEquals("Informática", texto(connection, "SELECT nome FROM public.cursos"));
                assertEquals("Português", texto(connection, "SELECT nome FROM public.disciplinas"));
                assertEquals(TEXTO_LONGO, texto(connection, "SELECT historico FROM public.peis"));
                assertEquals(TEXTO_LONGO, texto(connection, "SELECT objetivos FROM public.peas"));
                assertEquals(TEXTO_LONGO, texto(connection, "SELECT comentario_cognitivo FROM public.relatorios_acompanhamento"));
                assertEquals("Leitura", texto(connection, "SELECT afinidade FROM public.afinidades_pei"));
                assertEquals("BOM", texto(connection, "SELECT nivel_aprendizado FROM public.relatorio_habilidades"));
                assertEquals("COGNITIVO", texto(connection, "SELECT grupo FROM public.relatorio_aspectos"));
                assertEquals(TEXTO_LONGO, texto(connection, "SELECT necessidades_especificas FROM public.planos_acao"));
                assertEquals(1, numero(connection, "SELECT aluno_id FROM public.atendimentos"));
                assertEquals("2026-10-10", texto(connection, "SELECT data FROM public.atendimentos"));
                assertEquals("09:30:00", texto(connection, "SELECT hora FROM public.atendimentos"));
                String busca = texto(connection, "SELECT busca FROM public.atendimentos");
                assertTrue(busca.contains("observacoes de inclusao jose relatorio.pdf"), busca);
                assertFalse(busca.contains("uploads"));
                assertEquals("uploads/123e4567-e89b-12d3-a456-426614174000_Relatório.pdf", texto(connection, "SELECT documento_url FROM public.atendimentos"));
                assertEquals(versao.equals("7") ? 1 : 0, numero(connection, "SELECT count(*) FROM public.relatorio_documentos"));
                try (var sql = connection.createStatement()) {
                    assertEquals(1, sql.executeUpdate("UPDATE public.alunos SET matricula='MIG002' WHERE matricula='MIG001'"));
                    assertEquals("MIG002", texto(connection, "SELECT aluno_matricula FROM public.peis"));
                    assertEquals("MIG002", texto(connection, "SELECT aluno_matricula FROM public.peas"));
                    assertEquals(1, numero(connection, "SELECT pei_id FROM public.afinidades_pei"));
                    sql.execute("INSERT INTO public.alunos (matricula,nome,curso) VALUES ('MIG003','Outro aluno','Informática')");
                    assertEquals(2, numero(connection, "SELECT id_aluno FROM public.alunos WHERE matricula='MIG003'"));
                }
            }
            assertEquals(0, flyway.migrate().migrationsExecuted);
        }
    }

    @Test void falhaEmDataLegadaInvalidaSemAlterarRegistrosOuHistorico() throws Exception {
        try (var banco = new PostgresDeTeste()) {
            banco.flyway("6").migrate();
            try (var connection = banco.conectar(); var sql = connection.createStatement()) {
                sql.execute("INSERT INTO public.aluno (matricula,nome,curso) VALUES ('INVALIDO','Aluno fictício','Informática')");
                sql.execute("INSERT INTO public.atendimentos (aluno_id,data,hora,observacoes) VALUES (1,'data inválida','09:30','Conteúdo preservado')");
            }
            var flyway = banco.flyway(null);
            assertThrows(FlywayException.class, flyway::migrate);
            assertEquals("6", flyway.info().current().getVersion().toString());
            try (var connection = banco.conectar()) {
                assertEquals("data inválida", texto(connection, "SELECT data FROM public.atendimentos"));
                assertEquals("Conteúdo preservado", texto(connection, "SELECT observacoes FROM public.atendimentos"));
                assertEquals(1, numero(connection, "SELECT count(*) FROM public.aluno"));
                assertNull(texto(connection, "SELECT to_regclass('public.alunos')"));
                assertEquals(0, numero(connection, "SELECT count(*) FROM public.flyway_schema_history WHERE NOT success"));
            }
        }
    }

    @Test void mantemRestricoesERemoveSomenteFilhosDoRelatorioExcluido() throws Exception {
        try (var banco = new PostgresDeTeste()) {
            banco.flyway(null).migrate();
            try (var connection = banco.conectar()) {
                inserirRegistros(connection, 8);
                assertViolacao(connection, "23505", "INSERT INTO public.alunos (matricula,nome,curso) VALUES ('MIG001','Duplicado','Informática')");
                assertViolacao(connection, "23503", "INSERT INTO public.peis (aluno_matricula) VALUES ('INEXISTENTE')");
                assertViolacao(connection, "23514", "INSERT INTO public.relatorio_habilidades (relatorio_id,ordem,habilidade_desenvolvida,nivel_aprendizado) VALUES (1,2,'Leitura','INVALIDO')");
                assertViolacao(connection, "23514", "INSERT INTO public.relatorio_habilidades (relatorio_id,ordem,habilidade_desenvolvida,nivel_aprendizado) VALUES (1,8,'Leitura','BOM')");
                assertViolacao(connection, "23503", "DELETE FROM public.alunos WHERE matricula='MIG001'");
                try (var sql = connection.createStatement()) { sql.executeUpdate("DELETE FROM public.relatorios_acompanhamento WHERE id_relatorio=1"); }
                for (String tabela : new String[]{"relatorio_aspectos", "relatorio_habilidades", "relatorio_documentos"}) {
                    assertEquals(0, numero(connection, "SELECT count(*) FROM public." + tabela));
                }
                for (String tabela : new String[]{"alunos", "atendimentos", "peis", "peas"}) {
                    assertEquals(1, numero(connection, "SELECT count(*) FROM public." + tabela));
                }
            }
        }
    }

    private void inserirRegistros(Connection connection, int versao) throws Exception {
        String aluno = versao < 7 ? "aluno" : "alunos";
        String pei = versao < 7 ? "pei" : "peis";
        String pea = versao < 7 ? "pea" : "peas";
        String curso = versao < 7 ? "curso" : "cursos";
        String disciplina = versao < 7 ? "disciplina" : "disciplinas";
        try (var sql = connection.createStatement()) {
            sql.execute("INSERT INTO public." + aluno + " (matricula,nome,curso) VALUES ('MIG001','Ana Inclusão','Informática')");
            sql.execute("INSERT INTO public.usuarios (nome,email,senha_hash,perfil,ativo,data_cadastro) VALUES ('Profissional fictício','qa@example.com','hash-ficticio','PROFISSIONAL_CLAI',true,'2026-10-10')");
            sql.execute("INSERT INTO public." + curso + " (nome,nome_normalizado) VALUES ('Informática','informatica')");
            sql.execute("INSERT INTO public." + disciplina + " (nome,nome_normalizado) VALUES ('Português','portugues')");
            sql.execute("INSERT INTO public.atendimentos (data,hora,observacoes,profissional,documento_url,aluno_id) VALUES ('2026-10-10','09:30','Observações de inclusão','José','uploads/123e4567-e89b-12d3-a456-426614174000_Relatório.pdf',1)");
            sql.execute("INSERT INTO public." + pei + " (aluno_matricula,periodo_letivo) VALUES ('MIG001','2026.2')");
            sql.execute("INSERT INTO public.afinidades_pei (pei_id,afinidade) VALUES (1,'Leitura')");
            sql.execute("INSERT INTO public." + pea + " (aluno_matricula,disciplina,periodo_letivo,docente,objetivos,conteudos,estrategias_ensino,avaliacao_adaptada) VALUES ('MIG001','Português','2026.2','Docente fictício','Objetivos','Conteúdo','Estratégias','Avaliação')");
            sql.execute("INSERT INTO public.relatorios_acompanhamento (aluno_id,periodo_letivo,parecer,data_relatorio) VALUES (1,'2026.2','Parecer preservado','2026-10-10')");
            sql.execute("INSERT INTO public.relatorio_aspectos (relatorio_id,grupo,opcao) VALUES (1,'COGNITIVO','Compreende os conceitos')");
            sql.execute("INSERT INTO public.relatorio_habilidades (relatorio_id,ordem,habilidade_desenvolvida,nivel_aprendizado) VALUES (1,1,'Leitura','BOM')");
            sql.execute("INSERT INTO public.planos_acao (aluno_id,necessidades_especificas,percurso_educacional,principais_demandas,propostas_intervencao,assinatura_coordenador,data_documento,autor) VALUES (1,'Necessidades','Percurso','Demandas','Intervenção','Coordenação fictícia','2026-10-10','Profissional fictício')");
            if (versao >= 7) {
                sql.execute("UPDATE public.atendimentos SET busca='observacoes de inclusao jose relatorio.pdf'");
                sql.execute("INSERT INTO public.relatorio_documentos (relatorio_id,nome,arquivo,tipo,tamanho) VALUES (1,'Relatório.pdf','ficticio.pdf','application/pdf',1024)");
            }
        }
        for (String update : new String[]{"UPDATE public." + pei + " SET historico=?", "UPDATE public." + pea + " SET objetivos=?",
                "UPDATE public.relatorios_acompanhamento SET comentario_cognitivo=?", "UPDATE public.planos_acao SET necessidades_especificas=?"}) {
            try (var statement = connection.prepareStatement(update)) {
                statement.setString(1, TEXTO_LONGO);
                statement.executeUpdate();
            }
        }
    }

    private Map<String, Integer> checksums(Connection connection) throws Exception {
        var result = new HashMap<String, Integer>();
        try (var sql = connection.createStatement(); var rows = sql.executeQuery("SELECT version,checksum FROM public.flyway_schema_history WHERE version IS NOT NULL")) {
            while (rows.next()) result.put(rows.getString(1), rows.getInt(2));
        }
        return result;
    }

    private static String tipo(Connection connection, String tabela, String coluna) throws Exception {
        return texto(connection, "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='" + tabela + "' AND column_name='" + coluna + "'");
    }

    private static String texto(Connection connection, String query) throws Exception {
        try (var sql = connection.createStatement(); var result = sql.executeQuery(query)) {
            assertTrue(result.next(), query);
            return result.getString(1);
        }
    }

    private static long numero(Connection connection, String query) throws Exception {
        return Long.parseLong(texto(connection, query));
    }

    private static void assertViolacao(Connection connection, String estado, String comando) throws Exception {
        try (var sql = connection.createStatement()) {
            var erro = assertThrows(SQLException.class, () -> sql.execute(comando));
            assertEquals(estado, erro.getSQLState());
        }
    }
}
