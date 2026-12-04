package com.projetoCLAI.support;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;

class PostgresDeTesteTests {
    @ParameterizedTest
    @ValueSource(strings = {
            "jdbc:postgresql://db.equipe.example:5432/postgres",
            "jdbc:postgresql://127.0.0.1:55432/claiDB",
            "jdbc:postgresql://usuario@localhost:55432/postgres",
            "jdbc:postgresql:///postgres",
            "jdbc:h2:mem:teste"
    })
    void rejeitaBancoCompartilhadoOuUrlInvalida(String url) {
        assertThrows(IllegalArgumentException.class, () -> PostgresDeTeste.validarConexaoLocal(url));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "jdbc:postgresql://127.0.0.1:55432/postgres",
            "jdbc:postgresql://localhost:55432/postgres?sslmode=disable",
            "jdbc:postgresql://[::1]:55432/postgres"
    })
    void aceitaBancoAdministrativoLocal(String url) {
        assertDoesNotThrow(() -> PostgresDeTeste.validarConexaoLocal(url));
    }
}
