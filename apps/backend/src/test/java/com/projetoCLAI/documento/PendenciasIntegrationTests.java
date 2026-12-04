package com.projetoCLAI.documento;

import com.projetoCLAI.aluno.*;
import com.projetoCLAI.atendimento.*;
import com.projetoCLAI.auth.AuthController;
import com.projetoCLAI.pea.Pea;
import com.projetoCLAI.pea.PeaRepository;
import com.projetoCLAI.pei.Afinidades;
import com.projetoCLAI.pei.Pei;
import com.projetoCLAI.pei.repository.PeiRepository;
import com.projetoCLAI.planoacao.PlanoAcao;
import com.projetoCLAI.planoacao.PlanoAcaoRepository;
import com.projetoCLAI.relatorio.RelatorioAcompanhamento;
import com.projetoCLAI.relatorio.RelatorioHabilidade;
import com.projetoCLAI.relatorio.repository.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.rendering.PDFRenderer;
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

    @Test void exportaOsQuatroModelosComDadosDoRegistroAtual() throws Exception {
        long relatorioId = criarRelatorio();

        Pei pei = new Pei();
        pei.setAluno(aluno); pei.setPeriodoLetivo("2026.2"); pei.setDataCriacao(java.time.LocalDate.of(2026, 12, 2));
        pei.setHistorico("HISTORICO_UNICO_DA_ANA"); pei.setNecessidadesEspecificas("NECESSIDADE_UNICA_DA_ANA");
        pei.setDificuldades("DIFICULDADE_UNICA_DA_ANA"); pei.setPropostasAdaptacao("ADAPTACAO_UNICA_DA_ANA");
        Afinidades afinidade = new Afinidades(); afinidade.setPei(pei); afinidade.setAfinidade("INTERESSE_UNICO_DA_ANA");
        pei.setAfinidades(new ArrayList<>(List.of(afinidade)));
        pei = peis.save(pei);

        Pea pea = new Pea();
        pea.setAluno(aluno); pea.setDisciplina("Matemática"); pea.setPeriodoLetivo("2026.2"); pea.setDocente("Docente da Ana");
        pea.setObjetivos("OBJETIVO_INICIAL_DO_PEA"); pea.setConteudos("CONTEUDO_UNICO_DO_PEA");
        pea.setEstrategiasEnsino("METODOLOGIA_UNICA_DO_PEA"); pea.setAvaliacaoAdaptada("AVALIACAO_UNICA_DO_PEA");
        pea = peas.save(pea);
        Pea outroPea = new Pea();
        outroPea.setAluno(aluno); outroPea.setDisciplina("História"); outroPea.setPeriodoLetivo("2026.2"); outroPea.setDocente("Outro docente");
        outroPea.setObjetivos("DADO_DE_OUTRO_PEA"); outroPea.setConteudos("Outro conteúdo");
        outroPea.setEstrategiasEnsino("Outra metodologia"); outroPea.setAvaliacaoAdaptada("Outra avaliação");
        peas.save(outroPea);
        Aluno outroAluno = new Aluno(); outroAluno.setNome("Outro aluno"); outroAluno.setMatricula("PDF002");
        outroAluno.setCurso("Engenharia"); outroAluno = alunos.save(outroAluno);
        Pea peaDeOutroAluno = new Pea();
        peaDeOutroAluno.setAluno(outroAluno); peaDeOutroAluno.setDisciplina("Química"); peaDeOutroAluno.setPeriodoLetivo("2026.2");
        peaDeOutroAluno.setDocente("Outra docente"); peaDeOutroAluno.setObjetivos("DADO_DE_OUTRO_ALUNO");
        peaDeOutroAluno.setConteudos("Conteúdo de outro aluno"); peaDeOutroAluno.setEstrategiasEnsino("Metodologia de outro aluno");
        peaDeOutroAluno.setAvaliacaoAdaptada("Avaliação de outro aluno"); peas.save(peaDeOutroAluno);

        PlanoAcao plano = new PlanoAcao();
        plano.setAluno(aluno); plano.setResponsavelNome("Responsável da Ana"); plano.setResponsavelParentesco("Mãe");
        plano.setResponsavelContato("(83) 98888-1234"); plano.setPossuiComorbidades(true); plano.setComorbidades("COMORBIDADE_UNICA");
        plano.setUsoMedicacaoContinua(true); plano.setMedicacaoContinua("MEDICACAO_UNICA");
        plano.setServicosApoio("SERVICO_UNICO"); plano.setDocumentosComprobatorios("DOCUMENTO_UNICO");
        plano.setNecessidadesEspecificas("NECESSIDADE_DO_PLANO"); plano.setPercursoEducacional("PERCURSO_DO_PLANO");
        plano.setPrincipaisDemandas("DEMANDA_DO_PLANO"); plano.setPropostasIntervencao("INTERVENCAO_DO_PLANO");
        plano.setAssinaturaCoordenador("Coordenação CLAI"); plano.setDataDocumento(java.time.LocalDate.of(2026, 12, 2));
        plano.setAutor("Profissional de teste"); plano.setCriadoEm(java.time.LocalDateTime.of(2026, 12, 2, 12, 0));
        plano = planos.save(plano);

        verificarModelo("relatorio", relatorioId, List.of("RELATÓRIO DE ACOMPANHAMENTO INDIVIDUALIZADO", "Ana Inclusão", "Português", "Interage com os colegas", "Compreende os conceitos trabalhados", "Demonstra motivação e interesse", "COMENTARIO_RELACIONAMENTO", "COMENTARIO_COGNITIVO", "COMENTARIO_SOCIOEMOCIONAL", "AVANCOS_GERAIS", "DIFICULDADES_RELATADAS", "FATORES_EXTERNOS", "Evolução na comunicação e inclusão.", "Leitura"));
        verificarModelo("pei", pei.getId(), List.of("PLANO EDUCACIONAL INDIVIDUALIZADO", "Ana Inclusão", "HISTORICO_UNICO_DA_ANA", "INTERESSE_UNICO_DA_ANA", "ADAPTACAO_UNICA_DA_ANA"));
        verificarModelo("pea", pea.getId(), List.of("PLANO DE ENSINO ADAPTADO", "Ana Inclusão", "PDF001", "OBJETIVO_INICIAL_DO_PEA", "CONTEUDO_UNICO_DO_PEA", "AVALIACAO_UNICA_DO_PEA"));
        verificarModelo("plano", plano.getIdPlano(), List.of("PLANO DE AÇÃO", "Ana Inclusão", "Responsável da Ana", "COMORBIDADE_UNICA", "NECESSIDADE_DO_PLANO", "INTERVENCAO_DO_PLANO"));
        mvc.perform(get("/documentos/aluno/{id}", aluno.getIdAluno()).session(profissional()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAtendimentos").value(0))
                .andExpect(jsonPath("$.totalDocumentos").value(5))
                .andExpect(jsonPath("$.documentos[*].tipo", org.hamcrest.Matchers.hasItems("relatorio", "pei", "pea", "plano")))
                .andExpect(jsonPath("$.documentos[?(@.id == 'pea-" + peaDeOutroAluno.getId() + "')]").isEmpty());

        String pdfPea = textoPdf(exportPdf("pea", pea.getId()));
        assertFalse(pdfPea.contains("DADO_DE_OUTRO_PEA"), "A exportação usa somente o PEA indicado pelo ID.");
        assertFalse(pdfPea.contains("DADO_DE_OUTRO_ALUNO"), "A exportação não mistura registros de outro aluno.");
        pea.setObjetivos("OBJETIVO_ATUALIZADO_DO_PEA"); peas.save(pea);
        String pdfPeaAtualizado = textoPdf(exportPdf("pea", pea.getId()));
        assertTrue(pdfPeaAtualizado.contains("OBJETIVO_ATUALIZADO_DO_PEA"));
        assertFalse(pdfPeaAtualizado.contains("OBJETIVO_INICIAL_DO_PEA"));
        mvc.perform(get("/documentos/pea/{id}/pdf", pea.getId())) .andExpect(status().isUnauthorized());
    }

    @Test void exportaRelatorioComSeteHabilidades() throws Exception {
        RelatorioAcompanhamento completo = new RelatorioAcompanhamento();
        completo.setAluno(aluno); completo.setPeriodoLetivo("2026.2"); completo.setComponenteCurricular("Português");
        completo.setDocente("José"); completo.setDataRelatorio(java.time.LocalDate.of(2026, 12, 2));
        List<RelatorioHabilidade> habilidades = new ArrayList<>();
        for (int i = 1; i <= 7; i++) {
            RelatorioHabilidade habilidade = new RelatorioHabilidade(); habilidade.setRelatorio(completo);
            habilidade.setOrdem(i); habilidade.setHabilidadeDesenvolvida("HABILIDADE_MODELO_" + i);
            habilidade.setNivelAprendizado(i % 3 == 0 ? "OTIMO" : i % 3 == 1 ? "SATISFATORIO" : "BOM");
            habilidade.setObservacoes("OBSERVACAO_MODELO_" + i); habilidades.add(habilidade);
        }
        completo.setHabilidades(habilidades);
        completo = relatorios.save(completo);
        byte[] relatorioCompleto = exportPdf("relatorio", completo.getId());
        try (var documento = Loader.loadPDF(relatorioCompleto)) {
            String texto = new PDFTextStripper().getText(documento);
            for (int i = 1; i <= 7; i++) {
                assertTrue(texto.contains("HABILIDADE_MODELO_" + i));
                assertTrue(texto.contains("OBSERVACAO_MODELO_" + i));
            }
            assertEquals(5, documento.getNumberOfPages());
            salvarERenderizar("relatorio-sete", relatorioCompleto, documento);
        }
    }

    @Test void docxExpandeTextoNaCelulaSemReduzirAFonte() throws Exception {
        Pea pea = new Pea();
        pea.setAluno(aluno); pea.setDisciplina("Português"); pea.setPeriodoLetivo("2026.2"); pea.setDocente("Docente de teste");
        pea.setObjetivos("Linha de teste para verificar a expansão da célula.\n".repeat(100) + "FINAL_DOCX_LONGO");
        pea.setConteudos("Conteúdos"); pea.setEstrategiasEnsino("Estratégias"); pea.setAvaliacaoAdaptada("Avaliação");
        pea = peas.save(pea);
        try (var documento = Loader.loadPDF(exportPdf("pea", pea.getId()))) {
            assertTrue(documento.getNumberOfPages() > 2, "O texto extenso acrescenta páginas, sem encolher o formulário.");
            List<Float> sizes = new ArrayList<>();
            var stripper = new PDFTextStripper() {
                @Override protected void writeString(String text, List<org.apache.pdfbox.text.TextPosition> positions) throws java.io.IOException {
                    if (text.contains("Linha de teste")) positions.forEach(position -> sizes.add(position.getFontSizeInPt()));
                    super.writeString(text, positions);
                }
            };
            assertTrue(stripper.getText(documento).contains("FINAL_DOCX_LONGO"), "Todo o conteúdo deve permanecer no PDF.");
            assertFalse(sizes.isEmpty());
            assertTrue(sizes.stream().allMatch(size -> size >= 10f), "A fonte original permanece legível.");
        }
    }

    private void verificarModelo(String tipo, Long id, List<String> marcadores) throws Exception {
        byte[] bytes = exportPdf(tipo, id);
        try (var documento = Loader.loadPDF(bytes)) {
            assertEquals(org.apache.pdfbox.pdmodel.common.PDRectangle.A4.getWidth(), documento.getPage(0).getMediaBox().getWidth(), 1f);
            assertEquals(org.apache.pdfbox.pdmodel.common.PDRectangle.A4.getHeight(), documento.getPage(0).getMediaBox().getHeight(), 1f);
            String texto = new PDFTextStripper().getText(documento);
            for (String marcador : marcadores) assertTrue(texto.contains(marcador), tipo + " deve conter " + marcador);
            if (tipo.equals("relatorio")) assertTrue(texto.chars().filter(caractere -> caractere == 'X').count() > 1,
                    "O relatório deve marcar as opções persistidas além do X do título ANEXO V.");
            assertFalse(texto.contains("Não informado"), tipo + " mantém vazios os campos sem dados persistidos");
            salvarERenderizar(tipo, bytes, documento);
            Path pasta = Path.of(System.getProperty("java.io.tmpdir"), "clai-pdf-model-validation");
            System.out.println("PDF de validação " + tipo + ": " + pasta.toAbsolutePath());
        }
    }

    private void salvarERenderizar(String nome, byte[] bytes, org.apache.pdfbox.pdmodel.PDDocument documento) throws Exception {
        Path pasta = Path.of(System.getProperty("java.io.tmpdir"), "clai-pdf-model-validation");
        Files.createDirectories(pasta);
        Files.write(pasta.resolve(nome + ".pdf"), bytes);
        var renderer = new PDFRenderer(documento);
        for (int page = 0; page < documento.getNumberOfPages(); page++) {
            var image = renderer.renderImageWithDPI(page, 120);
            javax.imageio.ImageIO.write(image, "png", pasta.resolve(nome + "-" + (page + 1) + ".png").toFile());
        }
    }

    private byte[] exportPdf(String tipo, Long id) throws Exception {
        return mvc.perform(get("/documentos/{tipo}/{id}/pdf", tipo, id).session(profissional()))
                .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.startsWith("inline;")))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
    }

    private String textoPdf(byte[] bytes) throws Exception {
        try (var documento = Loader.loadPDF(bytes)) { return new PDFTextStripper().getText(documento); }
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
