package com.projetoCLAI.documento;

import org.apache.pdfbox.Loader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/** Converts the filled DOCX itself, retaining its page setup and native table layout. */
@Component
public class DocxPdfConverter {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(DocxPdfConverter.class);
    private final String executable;
    private final Semaphore slots = new Semaphore(2);

    public DocxPdfConverter(@Value("${clai.pdf.libreoffice-path:}") String executable) {
        this.executable = executable == null || executable.isBlank() ? defaultExecutable() : executable;
    }

    public byte[] convert(byte[] docx, String title) {
        Path directory = null;
        Process process = null;
        boolean acquired = false;
        try {
            acquired = slots.tryAcquire(30, TimeUnit.SECONDS);
            if (!acquired) throw new IllegalStateException("O conversor está ocupado. Tente gerar o PDF novamente.");
            directory = Files.createTempDirectory("clai-docx-");
            Path input = directory.resolve("documento.docx");
            Path output = directory.resolve("documento.pdf");
            Files.write(input, docx);
            process = new ProcessBuilder(executable,
                    "-env:UserInstallation=" + directory.resolve("profile").toUri().toASCIIString(),
                    "--headless", "--nologo", "--nodefault", "--norestore",
                    "--convert-to", "pdf:writer_pdf_Export", "--outdir", directory.toString(), input.toString())
                    .redirectErrorStream(true).redirectOutput(directory.resolve("conversion.log").toFile()).start();
            if (!process.waitFor(60, TimeUnit.SECONDS))
                throw new IllegalStateException("A conversão do documento excedeu o tempo limite. Tente novamente.");
            if (process.exitValue() != 0 || !Files.isRegularFile(output) || Files.size(output) == 0)
                throw new IllegalStateException("Não foi possível converter o modelo DOCX para PDF.");
            try (var document = Loader.loadPDF(Files.readAllBytes(output));
                 var bytes = new ByteArrayOutputStream()) {
                document.getDocumentInformation().setTitle(title);
                document.getDocumentInformation().setAuthor("CLAI · IFPB");
                document.save(bytes);
                return bytes.toByteArray();
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("A conversão do documento foi interrompida.", exception);
        } catch (IOException exception) {
            throw new IllegalStateException("Não foi possível executar o conversor de DOCX. Verifique o LibreOffice e LIBREOFFICE_PATH.", exception);
        } finally {
            if (process != null && process.isAlive()) {
                process.descendants().forEach(ProcessHandle::destroyForcibly);
                process.destroyForcibly();
                try { process.waitFor(5, TimeUnit.SECONDS); }
                catch (InterruptedException exception) { Thread.currentThread().interrupt(); }
            }
            if (directory != null) {
                try (var paths = Files.walk(directory)) {
                    for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
                } catch (IOException exception) {
                    log.warn("Não foi possível remover os arquivos temporários da conversão de DOCX.", exception);
                }
            }
            if (acquired) slots.release();
        }
    }

    private static String defaultExecutable() {
        if (System.getProperty("os.name").toLowerCase(java.util.Locale.ROOT).contains("win")) {
            for (String variable : new String[]{"ProgramFiles", "ProgramFiles(x86)"}) {
                String base = System.getenv(variable);
                if (base == null) continue;
                Path candidate = Path.of(base, "LibreOffice", "program", "soffice.com");
                if (Files.isRegularFile(candidate)) return candidate.toString();
            }
        }
        return "soffice";
    }
}
