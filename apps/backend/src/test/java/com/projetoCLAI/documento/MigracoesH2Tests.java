package com.projetoCLAI.documento;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class MigracoesH2Tests {
    @Test void validaChecksEmNovaConexaoAposMigrar() throws Exception {
        String url = "jdbc:h2:mem:migracoes_" + UUID.randomUUID().toString().replace("-", "")
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";
        var flyway = Flyway.configure().dataSource(url, "sa", "").cleanDisabled(true)
                .locations("classpath:db/migration").load();
        try {
            flyway.migrate();
            flyway.validate();
            try (var connection = DriverManager.getConnection(url, "sa", ""); var sql = connection.createStatement()) {
                sql.execute("INSERT INTO alunos (matricula,nome,curso) VALUES ('H2TESTE','Aluno fictício','Informática')");
                sql.execute("INSERT INTO relatorios_acompanhamento (aluno_id) VALUES (1)");
                sql.execute("INSERT INTO relatorio_habilidades (relatorio_id,ordem,habilidade_desenvolvida,nivel_aprendizado) VALUES (1,1,'Leitura','BOM')");
                SQLException erro = assertThrows(SQLException.class, () -> sql.execute(
                        "INSERT INTO relatorio_habilidades (relatorio_id,ordem,habilidade_desenvolvida,nivel_aprendizado) VALUES (1,2,'Escrita','INVALIDO')"));
                assertEquals("23513", erro.getSQLState());
                assertEquals(1, sql.executeUpdate("UPDATE relatorio_habilidades SET nivel_aprendizado='OTIMO' WHERE ordem=1"));
            }
            assertEquals(0, flyway.migrate().migrationsExecuted);
        } finally {
            try (var connection = DriverManager.getConnection(url, "sa", ""); var sql = connection.createStatement()) {
                sql.execute("SHUTDOWN");
            }
        }
    }
}
