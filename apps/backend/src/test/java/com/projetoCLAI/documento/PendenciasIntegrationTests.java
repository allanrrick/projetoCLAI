package com.projetoCLAI.documento;

import com.projetoCLAI.aluno.*;
import com.projetoCLAI.atendimento.*;
import com.projetoCLAI.auth.AuthController;
import com.projetoCLAI.pea.PeaRepository;
import com.projetoCLAI.pei.repository.PeiRepository;
import com.projetoCLAI.planoacao.PlanoAcaoRepository;
import com.projetoCLAI.relatorio.repository.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:pendencias;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "clai.allowed-origins=http://localhost:5175"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PendenciasIntegrationTests {
    static final Path uploads = temporaryDirectory();
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("clai.upload-dir", uploads::toString);
    }
    static Path temporaryDirectory() {
        try { return Files.createTempDirectory("clai-anexos-test-"); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
    @Autowired MockMvc mvc;
    @Autowired AlunoRepository alunos;
    @Autowired AtendimentoRepository atendimentos;
    @Autowired RelatorioAcompanhamentoRepository relatorios;
    @Autowired RelatorioDocumentoRepository anexos;
    @Autowired PeiRepository peis;
    @Autowired PeaRepository peas;
    @Autowired PlanoAcaoRepository planos;
    @Autowired PdfService pdf;
    Aluno aluno;

    @BeforeEach void preparar() {
        aluno = new Aluno(); aluno.setNome("Ana Inclusão"); aluno.setMatricula("PDF001"); aluno.setCurso("Informática");
        aluno = alunos.save(aluno);
    }
    @AfterEach void limpar() {
        anexos.deleteAll(); relatorios.deleteAll(); peis.deleteAll(); peas.deleteAll(); planos.deleteAll(); atendimentos.deleteAll(); alunos.deleteAll();
    }
    @AfterAll static void limparArquivos() throws Exception {
        try (var files = Files.walk(uploads)) {
            for (var file : files.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(file);
        }
    }
    MockHttpSession session(String perfil) {
        var session = new MockHttpSession();
        session.setAttribute(AuthController.ATTR_USUARIO_ID, 1L);
        session.setAttribute(AuthController.ATTR_USUARIO_NOME, "Profissional de teste");
        session.setAttribute(AuthController.ATTR_USUARIO_EMAIL, "teste@example.com");
        session.setAttribute(AuthController.ATTR_USUARIO_PERFIL, perfil);
        session.setAttribute(AuthController.ATTR_CSRF_TOKEN, "csrf-pendencias");
        return session;
    }
    MockHttpSession profissional() { return session("PROFISSIONAL_CLAI"); }
    long criarRelatorio() throws Exception {
        var response = mvc.perform(post("/relatorios").session(profissional()).header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias")
                .contentType("application/json").content("""
                {"alunoId":%d,"periodoLetivo":"2026.2","componenteCurricular":"Português","docente":"José",
                 "comentarioRelacionamento":"COMENTARIO_RELACIONAMENTO","comentarioCognitivo":"COMENTARIO_COGNITIVO",
                 "comentarioSocioemocional":"COMENTARIO_SOCIOEMOCIONAL","avancosGerais":"AVANCOS_GERAIS",
                 "relatoDificuldades":"DIFICULDADES_RELATADAS","fatoresExternos":"FATORES_EXTERNOS",
                 "parecer":"Evolução na comunicação e inclusão.","dataRelatorio":"2026-12-02",
                 "aspectos":[{"grupo":"RELACIONAMENTO","opcao":"Interage com os colegas"},
                 {"grupo":"COGNITIVO","opcao":"Compreende os conceitos trabalhados"},
                 {"grupo":"SOCIOEMOCIONAL","opcao":"Demonstra motivação e interesse"}],
                 "habilidades":[{"ordem":1,"habilidadeDesenvolvida":"Leitura","nivelAprendizado":"BOM"}]}
                """.formatted(aluno.getIdAluno())))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) com.jayway.jsonpath.JsonPath.read(response, "$.id")).longValue();
    }

    @Test void paginaNoBancoPreservaOrdemFiltrosEIsolamento() throws Exception {
        var outro = new Aluno(); outro.setNome("Outro"); outro.setMatricula("OUTRO"); outro.setCurso("Curso"); outro = alunos.save(outro);
        atendimentos.save(new Atendimento("2026-12-01", "10:00", "Observação de outro aluno", null, outro));
        var registros = new ArrayList<Atendimento>();
        for (int i = 0; i < 45; i++) registros.add(new Atendimento("2026-12-01", "10:00", "Observação número " + i, null, aluno));
        atendimentos.saveAll(registros);
        var ids = new HashSet<Integer>();
        for (int page = 0; page < 3; page++) {
            String json = mvc.perform(get("/atendimentos/PDF001").session(profissional()).param("page", "" + page).param("size", "20"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(45))
                    .andExpect(jsonPath("$.content", hasSize(page == 2 ? 5 : 20)))
                    .andExpect(jsonPath("$.last").value(page == 2)).andReturn().getResponse().getContentAsString();
            List<Integer> pageIds = com.jayway.jsonpath.JsonPath.read(json, "$.content[*].id");
            for (Integer id : pageIds) assertTrue(ids.add(id), "Nenhum registro pode ser repetido entre páginas");
            if (page == 0) assertEquals(registros.get(44).getId().intValue(), pageIds.get(0));
        }
        assertEquals(45, ids.size());
        mvc.perform(get("/atendimentos/PDF001").session(profissional()).param("page", "0").param("size", "2")
                .param("q", "OBSERVACAO").param("inicio", "2026-12-01").param("fim", "2026-12-01").param("ordem", "asc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].id").value(registros.get(0).getId()))
                .andExpect(jsonPath("$.totalElements").value(45));
        mvc.perform(get("/atendimentos/PDF001").session(profissional()).param("page", "0").param("q", "%"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void validaLimitesEPaginaVazia() throws Exception {
        mvc.perform(get("/atendimentos/PDF001").session(profissional()).param("page", "0"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content", hasSize(0))).andExpect(jsonPath("$.last").value(true));
        for (String size : List.of("0", "101", "-1")) mvc.perform(get("/atendimentos/PDF001").session(profissional())
                .param("page", "0").param("size", size)).andExpect(status().isBadRequest());
        mvc.perform(get("/atendimentos/PDF001").session(profissional()).param("page", "-1")).andExpect(status().isBadRequest());
    }

    @Test void anexaConsultaEBaixaDocumentosDoRelatorioAposNovaRequisicao() throws Exception {
        long id = criarRelatorio();
        byte[] original = "%PDF-1.4\nDocumento de assinatura".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var upload = new MockMultipartFile("documentos", "Assinatura José.pdf", "application/pdf", original);
        String json = mvc.perform(multipart("/relatorios/{id}/documentos", id).file(upload).session(profissional())
                .header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$[0].nome").value("Assinatura José.pdf"))
                .andExpect(jsonPath("$[0].arquivo").doesNotExist()).andReturn().getResponse().getContentAsString();
        Number docId = com.jayway.jsonpath.JsonPath.read(json, "$[0].id");
        mvc.perform(get("/relatorios/{id}", id).session(profissional())).andExpect(status().isOk())
                .andExpect(jsonPath("$.documentos", hasSize(1))).andExpect(jsonPath("$.habilidades", hasSize(1)));
        mvc.perform(get("/relatorios/{id}/documentos/{doc}", id, docId).session(profissional()))
                .andExpect(status().isOk()).andExpect(content().bytes(original)).andExpect(content().contentType("application/pdf"));
        long outro = criarRelatorio();
        mvc.perform(get("/relatorios/{id}/documentos/{doc}", outro, docId).session(profissional())).andExpect(status().isNotFound());
    }

    @Test void rejeitaArquivosInvalidosSemGravarParcialmenteEExigeCsrf() throws Exception {
        long id = criarRelatorio();
        var valido = new MockMultipartFile("documentos", "assinado.pdf", "application/pdf", "%PDF-1.4\n".getBytes());
        var falso = new MockMultipartFile("documentos", "falso.pdf", "application/pdf", "executavel".getBytes());
        mvc.perform(multipart("/relatorios/{id}/documentos", id).file(valido).file(falso).session(profissional())
                .header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias")).andExpect(status().isBadRequest());
        assertEquals(0, anexos.count());
        mvc.perform(multipart("/relatorios/{id}/documentos", id).file(valido).session(profissional())).andExpect(status().isForbidden());
        mvc.perform(multipart("/relatorios/{id}/documentos", 99999).file(valido).session(profissional())
                .header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias")).andExpect(status().isNotFound());
    }

    @Test void protegeDocumentosEPerfilPorSessaoEPermissao() throws Exception {
        for (String path : List.of("/documentos/aluno/" + aluno.getIdAluno(), "/documentos/relatorio/1/pdf", "/relatorios", "/aluno/PDF001/pei", "/aluno/PDF001/pea")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).session(session("ASSISTENTE"))).andExpect(status().isForbidden());
        }
    }

    @Test void exportaPdfRealComIdentificacaoEConteudoEContaDocumentos() throws Exception {
        long id = criarRelatorio();
        atendimentos.save(new Atendimento("2026-12-01", "09:00", "Primeiro atendimento com observações", null, aluno));
        var response = mvc.perform(get("/documentos/relatorio/{id}/pdf", id).session(profissional()))
                .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        try (var documento = Loader.loadPDF(response)) {
            String texto = new PDFTextStripper().getText(documento);
            assertTrue(texto.contains("Ana Inclusão")); assertTrue(texto.contains("Português"));
            assertTrue(texto.contains("Evolução na comunicação e inclusão.")); assertTrue(texto.contains("Leitura"));
        }
        mvc.perform(get("/documentos/aluno/{id}", aluno.getIdAluno()).session(profissional()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAtendimentos").value(1))
                .andExpect(jsonPath("$.totalDocumentos").value(1)).andExpect(jsonPath("$.documentos[0].tipo").value("relatorio"));
        mvc.perform(get("/documentos/relatorio/99999/pdf").session(profissional())).andExpect(status().isNotFound());
        mvc.perform(get("/documentos/desconhecido/1/pdf").session(profissional())).andExpect(status().isNotFound());
    }

    @Test void converteImagemAnexadaParaPdfEPreservaPdfOriginal() throws Exception {
        long id = criarRelatorio();
        var image = new java.awt.image.BufferedImage(20, 10, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var buffer = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image, "png", buffer);
        String json = mvc.perform(multipart("/relatorios/{id}/documentos", id)
                .file(new MockMultipartFile("documentos", "assinatura.png", "image/png", buffer.toByteArray()))
                .session(profissional()).header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Number docId = com.jayway.jsonpath.JsonPath.read(json, "$[0].id");
        byte[] arquivo = mvc.perform(get("/documentos/anexo-relatorio/{id}/pdf", docId).session(profissional()))
                .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        try (var documento = Loader.loadPDF(arquivo)) {
            assertEquals(1, documento.getNumberOfPages());
            assertTrue(documento.getPage(0).getResources().getXObjectNames().iterator().hasNext());
        }
        byte[] original = "%PDF-1.4\nAssinatura".getBytes();
        String originalJson = mvc.perform(multipart("/relatorios/{id}/documentos", id)
                .file(new MockMultipartFile("documentos", "assinatura.pdf", "application/pdf", original))
                .session(profissional()).header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Number originalId = com.jayway.jsonpath.JsonPath.read(originalJson, "$[0].id");
        mvc.perform(get("/documentos/anexo-relatorio/{id}/pdf", originalId).session(profissional()))
                .andExpect(status().isOk()).andExpect(content().bytes(original));
    }

    @Test void limitaQuantidadeTamanhoEAceitaOrigemConfigurada() throws Exception {
        long id = criarRelatorio();
        var builder = multipart("/relatorios/{id}/documentos", id);
        for (int i = 0; i < 6; i++) builder.file(new MockMultipartFile("documentos", "assinado.pdf", "application/pdf", "%PDF-1.4".getBytes()));
        mvc.perform(builder.session(profissional()).header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias"))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart("/relatorios/{id}/documentos", id)
                .file(new MockMultipartFile("documentos", "grande.pdf", "application/pdf", new byte[(int) FileStorageService.MAX_SIZE + 1]))
                .session(profissional()).header(AuthController.CSRF_HEADER_NAME, "csrf-pendencias"))
                .andExpect(status().isPayloadTooLarge());
        mvc.perform(options("/relatorios").header("Origin", "http://localhost:5175")
                .header("Access-Control-Request-Method", "POST").header("Access-Control-Request-Headers", "X-CSRF-TOKEN"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5175"));
        mvc.perform(options("/relatorios").header("Origin", "https://origem-nao-permitida.example")
                .header("Access-Control-Request-Method", "POST")).andExpect(status().isForbidden());
    }

    @Test void pdfDivideTextoLongoEmPaginasSemPerderConteudo() throws Exception {
        String texto = ("Observações e estratégias de inclusão.\n").repeat(300) + "Fim do parecer";
        byte[] resultado = pdf.gerar("Relatório", List.of(new PdfService.Campo("Parecer", texto), new PdfService.Campo("Palavra longa", "A".repeat(500))));
        try (var documento = Loader.loadPDF(resultado)) {
            assertTrue(documento.getNumberOfPages() > 1);
            assertTrue(new PDFTextStripper().getText(documento).contains("Fim do parecer"));
        }
    }
}
