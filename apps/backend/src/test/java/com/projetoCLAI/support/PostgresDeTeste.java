package com.projetoCLAI.support;

import org.flywaydb.core.Flyway;

import java.net.URI;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Set;
import java.util.UUID;

/** Cria somente bancos próprios em uma instância local explicitamente informada para testes. */
public final class PostgresDeTeste implements AutoCloseable {
    private final String adminUrl;
    private final String usuario;
    private final String senha;
    private final String nome = "clai_test_" + UUID.randomUUID().toString().replace("-", "");
    private final String url;

    public PostgresDeTeste() throws SQLException {
        adminUrl = obrigatoria("CLAI_TEST_POSTGRES_URL");
        validarConexaoLocal(adminUrl);
        usuario = obrigatoria("CLAI_TEST_POSTGRES_USER");
        senha = obrigatoria("CLAI_TEST_POSTGRES_PASSWORD");
        url = adminUrl.replaceFirst("/postgres(?=\\?|$)", "/" + nome);
        try (var connection = DriverManager.getConnection(adminUrl, usuario, senha);
             var sql = connection.createStatement()) {
            sql.execute("CREATE DATABASE " + nome);
        }
    }

    public static void validarConexaoLocal(String jdbcUrl) {
        if (jdbcUrl == null || !jdbcUrl.startsWith("jdbc:postgresql://")) {
            throw new IllegalArgumentException("Informe uma URL JDBC PostgreSQL local para os testes.");
        }
        URI uri = URI.create(jdbcUrl.substring("jdbc:".length()));
        if (uri.getHost() == null || !Set.of("127.0.0.1", "localhost", "[::1]", "::1").contains(uri.getHost())
                || !"/postgres".equals(uri.getPath()) || uri.getUserInfo() != null) {
            throw new IllegalArgumentException("Os testes aceitam apenas o banco administrativo postgres em loopback.");
        }
    }

    private static String obrigatoria(String variavel) {
        String valor = System.getenv(variavel);
        if (valor == null || valor.isBlank()) {
            throw new IllegalStateException("Configure " + variavel + " para a instância PostgreSQL isolada.");
        }
        return valor;
    }

    public String url() { return url; }
    public String usuario() { return usuario; }
    public String senha() { return senha; }
    public String nome() { return nome; }

    public Connection conectar() throws SQLException {
        return DriverManager.getConnection(url, usuario, senha);
    }

    public Flyway flyway(String target) {
        var config = Flyway.configure().dataSource(url, usuario, senha)
                .locations("classpath:db/migration").cleanDisabled(true).baselineOnMigrate(false);
        if (target != null) config.target(target);
        return config.load();
    }

    @Override
    public void close() throws SQLException {
        try (var connection = DriverManager.getConnection(adminUrl, usuario, senha);
             var sql = connection.createStatement()) {
            sql.execute("DROP DATABASE IF EXISTS " + nome + " WITH (FORCE)");
        }
    }
}
