package com.projetoCLAI.support;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

public abstract class BancoIntegrationTests {
    private static final class PostgresCompartilhado {
        static final PostgresDeTeste BANCO = criar();

        private static PostgresDeTeste criar() {
            try {
                var banco = new PostgresDeTeste();
                Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                    try { banco.close(); }
                    catch (Exception exception) {
                        System.err.println("Não foi possível remover o banco temporário " + banco.nome());
                    }
                }, "encerra-postgres-de-teste"));
                return banco;
            } catch (Exception exception) {
                throw new IllegalStateException("Não foi possível criar o banco PostgreSQL isolado.", exception);
            }
        }
    }

    @DynamicPropertySource
    static void bancoDeIntegracao(DynamicPropertyRegistry registry) {
        if (!Boolean.getBoolean("clai.tests.postgres")) return;
        var banco = PostgresCompartilhado.BANCO;
        registry.add("spring.datasource.url", banco::url);
        registry.add("spring.datasource.username", banco::usuario);
        registry.add("spring.datasource.password", banco::senha);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
    }
}
