package com.projetoCLAI.documento;

import org.junit.jupiter.api.Test;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Properties;
import static org.junit.jupiter.api.Assertions.*;

class MigracoesPublicadasTests {
    @Test void preservaConteudoDasSeteMigracoesPublicadas() throws Exception {
        var checksums = new Properties();
        try (var input = getClass().getResourceAsStream("/db/migration-checksums.properties")) {
            assertNotNull(input);
            checksums.load(input);
        }
        assertEquals(7, checksums.size());
        for (String arquivo : checksums.stringPropertyNames()) {
            try (var input = getClass().getResourceAsStream("/db/migration/" + arquivo)) {
                assertNotNull(input, arquivo);
                var sql = new String(input.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
                var hash = MessageDigest.getInstance("SHA-256").digest(sql.getBytes(StandardCharsets.UTF_8));
                assertEquals(checksums.getProperty(arquivo), HexFormat.of().formatHex(hash),
                        "Migração já publicada: crie uma nova versão em vez de alterar " + arquivo);
            }
        }
    }
}
