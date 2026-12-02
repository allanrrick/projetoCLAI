package com.projetoCLAI.documento;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.DriverManager;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

/** Usa bancos temporários próprios; nunca limpa o banco informado na conexão administrativa. */
@EnabledIfEnvironmentVariable(named = "CLAI_TEST_POSTGRES_URL", matches = ".+")
class MigracoesPostgresTests {
    @Test void migraBancoNovoEAtualizaV6PreservandoDados() throws Exception {
        String adminUrl = System.getenv("CLAI_TEST_POSTGRES_URL");
        String user = System.getenv().getOrDefault("CLAI_TEST_POSTGRES_USER", "clai");
        String password = System.getenv().getOrDefault("CLAI_TEST_POSTGRES_PASSWORD", "clai-dev-only");
        for (boolean atualizar : new boolean[]{false, true}) {
            String database = "clai_migration_test_" + UUID.randomUUID().toString().replace("-", "");
            try (var admin = DriverManager.getConnection(adminUrl, user, password); var statement = admin.createStatement()) {
                statement.execute("CREATE DATABASE " + database);
                try {
                    String url = adminUrl.replaceFirst("/[^/?]+(?=\\?|$)", "/" + database);
                    if (atualizar) {
                        Flyway.configure().dataSource(url, user, password).locations("classpath:db/migration").target("6").load().migrate();
                        try (var connection = DriverManager.getConnection(url, user, password); var sql = connection.createStatement()) {
                            sql.execute("INSERT INTO public.aluno (matricula,nome,curso) VALUES ('MIG001','Ana Inclusão','Informática')");
                            sql.execute("INSERT INTO public.atendimentos (data,hora,observacoes,profissional,documento_url,aluno_id) "
                                    + "VALUES ('2026-10-10','09:30','Observações de inclusão','José','uploads/123e4567-e89b-12d3-a456-426614174000_Relatório.pdf',1)");
                            sql.execute("INSERT INTO public.pei (aluno_matricula,periodo_letivo) VALUES ('MIG001','2026.2')");
                        }
                    }
                    var flyway = Flyway.configure().dataSource(url, user, password).locations("classpath:db/migration").load();
                    flyway.migrate(); flyway.validate();
                    assertEquals("7", flyway.info().current().getVersion().toString());
                    try (var connection = DriverManager.getConnection(url, user, password); var sql = connection.createStatement()) {
                        try (var result = sql.executeQuery("SELECT count(*) FROM public.usuarios")) {
                            result.next(); assertEquals(0, result.getInt(1), "Sem seed de dev ao executar apenas migrações comuns");
                        }
                        if (atualizar) {
                            try (var result = sql.executeQuery("SELECT data,hora,busca,aluno_id FROM public.atendimentos")) {
                                assertTrue(result.next());
                                assertEquals("2026-10-10", result.getDate(1).toString());
                                assertEquals("09:30:00", result.getTime(2).toString());
                                assertTrue(result.getString(3).contains("observacoes de inclusao jose relatorio.pdf"));
                                assertFalse(result.getString(3).contains("uploads"));
                                assertEquals(1, result.getLong(4));
                            }
                            try (var result = sql.executeQuery("SELECT aluno_matricula FROM public.peis")) {
                                assertTrue(result.next()); assertEquals("MIG001", result.getString(1));
                            }
                        }
                    }
                } finally { statement.execute("DROP DATABASE " + database + " WITH (FORCE)"); }
            }
        }
    }
}
