package com.projetoCLAI.atendimento;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.UUID;

@Service
public class FileStorageService {
    public static final long MAX_SIZE = 10 * 1024 * 1024;
    private final Path uploadDir;

    public FileStorageService(@Value("${clai.upload-dir:uploads}") String diretorio) {
        uploadDir = Path.of(diretorio).toAbsolutePath().normalize();
        try {
            Files.createDirectories(uploadDir);
        } catch (IOException e) {
            throw new IllegalStateException("Não foi possível criar a pasta de uploads", e);
        }
    }

    public String tipoValidado(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecione um documento não vazio.");
        }
        if (file.getSize() > MAX_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Cada documento deve ter até 10 MB.");
        }
        try (var input = file.getInputStream()) {
            byte[] signature = input.readNBytes(8);
            String nome = nomeOriginal(file).toLowerCase(java.util.Locale.ROOT);
            if (signature.length >= 5 && new String(signature, 0, 5, java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-")
                    && nome.endsWith(".pdf")) return "application/pdf";
            if (signature.length == 8 && java.util.Arrays.equals(signature,
                    new byte[]{(byte)137, 80, 78, 71, 13, 10, 26, 10}) && nome.endsWith(".png")) return "image/png";
            if (signature.length >= 3 && signature[0] == (byte)255 && signature[1] == (byte)216 && signature[2] == (byte)255
                    && (nome.endsWith(".jpg") || nome.endsWith(".jpeg"))) return "image/jpeg";
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Não foi possível ler o documento.", e);
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envie apenas PDF, PNG ou JPEG com conteúdo válido.");
    }

    public String nomeOriginal(MultipartFile file) {
        String nome = file.getOriginalFilename();
        if (nome == null || nome.isBlank()) return "documento";
        nome = nome.replace('\\', '/');
        nome = nome.substring(nome.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}\";]", "_");
        return nome.length() > 200 ? nome.substring(nome.length() - 200) : nome;
    }

    public String salvarFicheiro(MultipartFile file) {
        if (file == null || file.isEmpty()) return null;
        tipoValidado(file);
        String nome = UUID.randomUUID() + "_" + nomeOriginal(file);
        Path destino = uploadDir.resolve(nome);
        try (var input = file.getInputStream()) {
            Files.copy(input, destino);
            return nome;
        } catch (IOException e) {
            apagar(nome);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Erro ao guardar o documento.", e);
        }
    }

    public Resource carregar(String nome) {
        Path caminho = uploadDir.resolve(nome).normalize();
        if (!caminho.getParent().equals(uploadDir) || !Files.isRegularFile(caminho, LinkOption.NOFOLLOW_LINKS)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Documento não encontrado.");
        }
        try {
            return new UrlResource(caminho.toUri());
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Erro ao ler o documento.", e);
        }
    }

    public void apagar(String nome) {
        Path caminho = uploadDir.resolve(nome).normalize();
        if (!caminho.getParent().equals(uploadDir)) return;
        try { Files.deleteIfExists(caminho); }
        catch (IOException e) { throw new IllegalStateException("Erro ao remover documento temporário.", e); }
    }
}
