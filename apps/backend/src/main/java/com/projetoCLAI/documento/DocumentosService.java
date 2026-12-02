package com.projetoCLAI.documento;

import com.projetoCLAI.aluno.*;
import com.projetoCLAI.atendimento.*;
import com.projetoCLAI.pea.*;
import com.projetoCLAI.pei.*;
import com.projetoCLAI.pei.repository.PeiRepository;
import com.projetoCLAI.planoacao.*;
import com.projetoCLAI.relatorio.*;
import com.projetoCLAI.relatorio.repository.RelatorioAcompanhamentoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.beans.Introspector;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class DocumentosService {
    private final AlunoRepository alunos;
    private final AtendimentoRepository atendimentos;
    private final RelatorioAcompanhamentoRepository relatorios;
    private final PeiRepository peis;
    private final PeaRepository peas;
    private final PlanoAcaoRepository planos;
    private final PdfService pdf;
    private final com.projetoCLAI.relatorio.repository.RelatorioDocumentoRepository anexos;
    private final FileStorageService storage;

    public record DocumentoAluno(String id, String tipo, String nome, String data, String url, String tipoPdf, Long idPdf) {}
    public record PerfilAluno(Aluno aluno, long totalAtendimentos, int totalDocumentos, List<DocumentoAluno> documentos) {}

    @Transactional(readOnly = true)
    public PerfilAluno perfil(Long id) {
        var aluno = alunos.findById(id).orElseThrow(DocumentosService::ausente);
        List<DocumentoAluno> docs = new ArrayList<>();
        for (var item : relatorios.findByAluno_IdAlunoOrderByDataRelatorioDescIdDesc(id)) {
            docs.add(resumo("relatorio", item.getId(), "Relatório · " + item.getComponenteCurricular(), item.getDataRelatorio()));
            for (var anexo : item.getDocumentos()) {
                docs.add(new DocumentoAluno("anexo-relatorio-" + anexo.getId(), "anexo", anexo.getNome(),
                        anexo.getCriadoEm().toLocalDate().toString(), anexo.getUrl(), "anexo-relatorio", anexo.getId()));
            }
        }
        for (var item : peis.findByAluno_Matricula(aluno.getMatricula()))
            docs.add(resumo("pei", item.getId(), "PEI · " + item.getPeriodoLetivo(), item.getDataCriacao()));
        for (var item : peas.findByAluno_MatriculaOrderByDataCriacaoDescIdDesc(aluno.getMatricula()))
            docs.add(resumo("pea", item.getId(), "PEA · " + item.getDisciplina(), item.getDataCriacao()));
        for (var item : planos.findByAluno_IdAlunoOrderByDataDocumentoDescIdPlanoDesc(id))
            docs.add(resumo("plano", item.getIdPlano(), "Plano de ação", item.getDataDocumento()));
        // Consulta apenas atendimentos com anexos; não carrega o histórico completo para contar registros.
        for (var item : atendimentos.findByAlunoIdAlunoAndDocumentoUrlIsNotNull(id)) {
            var nome = item.getDocumentoUrl().replace('\\', '/');
            nome = nome.substring(nome.lastIndexOf('/') + 1);
            docs.add(new DocumentoAluno("anexo-atendimento-" + item.getId(), "anexo", nome.replaceFirst("^[0-9a-fA-F-]{36}_", ""),
                    item.getData(), "/atendimentos/documentos/" + org.springframework.web.util.UriUtils.encodePathSegment(nome, java.nio.charset.StandardCharsets.UTF_8), "anexo-atendimento", item.getId()));
        }
        docs.sort(Comparator.comparing(DocumentoAluno::data).reversed().thenComparing(DocumentoAluno::id));
        return new PerfilAluno(aluno, atendimentos.countByAlunoIdAluno(id), docs.size(), docs);
    }

    private DocumentoAluno resumo(String tipo, Long id, String nome, LocalDate data) {
        return new DocumentoAluno(tipo + "-" + id, tipo, nome, data == null ? "" : data.toString(),
                "/documentos/" + tipo + "/" + id + "/pdf", tipo, id);
    }

    @Transactional(readOnly = true)
    public byte[] exportar(String tipo, Long id) {
        Object documento;
        Aluno aluno;
        String titulo;
        switch (tipo) {
            case "anexo-relatorio" -> {
                var anexo = anexos.findById(id).orElseThrow(DocumentosService::ausente);
                return pdf.converterAnexo(storage.carregar(anexo.getArquivo()), anexo.getNome());
            }
            case "anexo-atendimento" -> {
                var item = atendimentos.findById(id).orElseThrow(DocumentosService::ausente);
                if (item.getDocumentoUrl() == null) throw ausente();
                String nome = item.getDocumentoUrl().replace('\\', '/');
                nome = nome.substring(nome.lastIndexOf('/') + 1);
                return pdf.converterAnexo(storage.carregar(nome), nome.replaceFirst("^[0-9a-fA-F-]{36}_", ""));
            }
            case "relatorio" -> {
                var item = relatorios.findById(id).orElseThrow(DocumentosService::ausente);
                documento = item; aluno = item.getAluno(); titulo = "Relatório de acompanhamento individualizado";
            }
            case "pei" -> {
                var item = peis.findById(id).orElseThrow(DocumentosService::ausente);
                documento = item; aluno = item.getAluno(); titulo = "Plano Educacional Individualizado (PEI)";
            }
            case "pea" -> {
                var item = peas.findById(id).orElseThrow(DocumentosService::ausente);
                documento = item; aluno = item.getAluno(); titulo = "Plano Educacional Adaptado (PEA)";
            }
            case "plano" -> {
                var item = planos.findById(id).orElseThrow(DocumentosService::ausente);
                documento = item; aluno = item.getAluno(); titulo = "Plano de ação da CLAI";
            }
            case "atendimento" -> {
                var item = atendimentos.findById(id).orElseThrow(DocumentosService::ausente);
                documento = item; aluno = item.getAluno(); titulo = "Registro de atendimento";
            }
            default -> throw ausente();
        }
        List<PdfService.Campo> campos = new ArrayList<>();
        campos.add(new PdfService.Campo("Aluno", aluno.getNome()));
        campos.add(new PdfService.Campo("Matrícula", aluno.getMatricula()));
        campos.add(new PdfService.Campo("Curso", aluno.getCurso()));
        campos.add(new PdfService.Campo("E-mail", aluno.getEmail()));
        descrever(documento, "", campos);
        return pdf.gerar(titulo, campos);
    }

    private void descrever(Object bean, String prefixo, List<PdfService.Campo> campos) {
        // Apenas documentos conhecidos chegam aqui; relações inversas e caminhos internos são excluídos.
        Set<String> ignorar = Set.of("class", "aluno", "alunoId", "alunoMatricula", "id", "idPlano", "arquivo",
                "url", "documentoUrl", "relatorio", "pei", "hibernateLazyInitializer", "busca");
        try {
            for (var property : Introspector.getBeanInfo(bean.getClass()).getPropertyDescriptors()) {
                if (ignorar.contains(property.getName()) || property.getReadMethod() == null) continue;
                Object valor = property.getReadMethod().invoke(bean);
                String label = prefixo + rotulo(property.getName());
                if (valor instanceof Collection<?> items) {
                    int i = 0;
                    for (Object item : items) descrever(item, label + " " + (++i) + " · ", campos);
                } else {
                    String texto = valor == null ? "" : valor instanceof Boolean flag ? (flag ? "Sim" : "Não")
                            : valor instanceof LocalDate date ? date.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"))
                            : valor instanceof java.time.LocalDateTime dateTime ? dateTime.format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))
                            : valor.toString();
                    campos.add(new PdfService.Campo(label, texto));
                }
            }
        } catch (ReflectiveOperationException | java.beans.IntrospectionException e) {
            throw new IllegalStateException("Não foi possível formatar o documento.", e);
        }
    }

    private String rotulo(String nome) {
        String texto = nome.replaceAll("([a-z])([A-Z])", "$1 $2").toLowerCase(Locale.ROOT);
        for (var termo : Map.ofEntries(Map.entry("observacoes", "observações"), Map.entry("especificas", "específicas"),
                Map.entry("criacao", "criação"), Map.entry("adaptacao", "adaptação"), Map.entry("avaliacao", "avaliação"),
                Map.entry("intervencao", "intervenção"), Map.entry("medicacao", "medicação"), Map.entry("relacao", "relação"),
                Map.entry("periodo", "período"), Map.entry("descricao", "descrição"), Map.entry("comentario", "comentário"), Map.entry("avancos", "avanços"), Map.entry("relatorio", "relatório"), Map.entry("opcao", "opção"), Map.entry("continuo", "contínuo"), Map.entry("continua", "contínua")).entrySet())
            texto = texto.replace(termo.getKey(), termo.getValue());
        return Character.toUpperCase(texto.charAt(0)) + texto.substring(1);
    }

    private static ResponseStatusException ausente() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Aluno ou documento não encontrado.");
    }
}
