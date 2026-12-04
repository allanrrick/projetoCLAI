package com.projetoCLAI.documento;

import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.springframework.stereotype.Service;
import java.io.*;
import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Locale;
import java.util.function.Consumer;
import java.time.format.DateTimeFormatter;
import com.projetoCLAI.aluno.Aluno;
import com.projetoCLAI.pea.Pea;
import com.projetoCLAI.pei.Pei;
import com.projetoCLAI.planoacao.PlanoAcao;
import com.projetoCLAI.relatorio.RelatorioAcompanhamento;
import com.projetoCLAI.relatorio.RelatorioAspecto;
import com.projetoCLAI.relatorio.RelatorioHabilidade;

@Service
public class PdfService {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private final DocxPdfConverter converter;

    public PdfService(DocxPdfConverter converter) { this.converter = converter; }

    public record Campo(String nome, String texto) {}

    public byte[] gerar(String titulo, List<Campo> campos) {
        try (PDDocument pdf = new PDDocument();
             InputStream fonte = getClass().getResourceAsStream("/fonts/DejaVuSans.ttf");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var font = PDType0Font.load(pdf, fonte);
            var writer = new Writer(pdf, font, titulo);
            writer.line("IFPB · Campus Cajazeiras", 12);
            writer.line("Coordenação Local de Acessibilidade e Inclusão", 11);
            writer.line(titulo, 16);
            for (Campo campo : campos) {
                writer.space();
                writer.line(campo.nome(), 11);
                writer.line(campo.texto() == null || campo.texto().isBlank() ? "Não informado" : campo.texto(), 10);
            }
            writer.close();
            for (int i = 0; i < pdf.getNumberOfPages(); i++) {
                try (var footer = new PDPageContentStream(pdf, pdf.getPage(i), PDPageContentStream.AppendMode.APPEND, true)) {
                    footer.beginText(); footer.setFont(font, 9); footer.newLineAtOffset(44, 24);
                    footer.showText("CLAI · Página " + (i + 1) + " de " + pdf.getNumberOfPages()); footer.endText();
                }
            }
            pdf.getDocumentInformation().setTitle(titulo);
            pdf.getDocumentInformation().setAuthor("CLAI · IFPB");
            pdf.save(output);
            return output.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Não foi possível gerar o PDF.", e);
        }
    }

    public byte[] converterAnexo(org.springframework.core.io.Resource recurso, String nome) {
        try (var input = recurso.getInputStream()) {
            byte[] bytes = input.readAllBytes();
            if (bytes.length >= 5 && new String(bytes, 0, 5, java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-")) return bytes;
            try (var documento = new PDDocument(); var output = new ByteArrayOutputStream()) {
                var imagem = org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject.createFromByteArray(documento, bytes, nome);
                var page = new PDPage(PDRectangle.A4); documento.addPage(page);
                float scale = Math.min((PDRectangle.A4.getWidth() - 64) / imagem.getWidth(),
                        (PDRectangle.A4.getHeight() - 64) / imagem.getHeight());
                float width = imagem.getWidth() * scale, height = imagem.getHeight() * scale;
                try (var stream = new PDPageContentStream(documento, page)) {
                    stream.drawImage(imagem, (PDRectangle.A4.getWidth() - width) / 2, (PDRectangle.A4.getHeight() - height) / 2, width, height);
                }
                documento.getDocumentInformation().setTitle(nome);
                documento.save(output); return output.toByteArray();
            }
        } catch (IOException | IllegalArgumentException e) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Não foi possível converter este anexo para PDF.", e);
        }
    }

    public byte[] relatorio(RelatorioAcompanhamento relatorio, Aluno aluno) {
        return fill("relatorio.docx", "Relatório de Acompanhamento Individualizado", template -> {
            template.field(0, "Nome do estudante:", aluno.getNome());
            template.field(1, "Matrícula:", aluno.getMatricula());
            template.field(2, "Curso:", aluno.getCurso());
            template.field(3, "Período letivo:", relatorio.getPeriodoLetivo());
            template.field(4, "Componente Curricular:", relatorio.getComponenteCurricular());
            template.field(5, "Docente:", relatorio.getDocente());
            aspects(template, 7, "RELACIONAMENTO", relatorio.getAspectos());
            aspects(template, 8, "COGNITIVO", relatorio.getAspectos());
            aspects(template, 9, "SOCIOEMOCIONAL", relatorio.getAspectos());
            template.answer(7, 7, relatorio.getComentarioRelacionamento());
            template.answer(8, 9, relatorio.getComentarioCognitivo());
            template.answer(9, 11, relatorio.getComentarioSocioemocional());
            template.answer(10, 1, relatorio.getAvancosGerais());
            template.answer(11, 1, relatorio.getRelatoDificuldades());
            template.answer(12, 1, relatorio.getFatoresExternos());

            List<RelatorioHabilidade> skills = relatorio.getHabilidades() == null ? List.of()
                    : relatorio.getHabilidades().stream().sorted(Comparator.comparing(
                            RelatorioHabilidade::getOrdem, Comparator.nullsLast(Integer::compareTo))).limit(7).toList();
            for (int i = 0; i < skills.size(); i++) {
                RelatorioHabilidade skill = skills.get(i);
                int row = 14 + i;
                template.answer(row, 1, skill.getHabilidadeDesenvolvida());
                String level = switch (value(skill.getNivelAprendizado()).toUpperCase(Locale.ROOT)) {
                    case "SATISFATORIO" -> "Satisfatório";
                    case "BOM" -> "Bom";
                    case "OTIMO" -> "Ótimo";
                    default -> "";
                };
                if (!level.isBlank()) template.option(row, 6, level);
                template.answer(row, 9, skill.getObservacoes());
            }
            template.answer(21, 2, relatorio.getParecer());
            if (relatorio.getDataRelatorio() != null) template.bodyField("Data:", DATE.format(relatorio.getDataRelatorio()));
        });
    }

    public byte[] pea(Pea pea, Aluno aluno) {
        return fill("pea.docx", "Plano de Ensino Adaptado", template -> {
            template.field(0, "Nome do estudante:", aluno.getNome());
            template.field(1, "Matrícula:", aluno.getMatricula());
            template.field(2, "Curso:", aluno.getCurso());
            template.field(3, "Componente Curricular:", pea.getDisciplina());
            template.field(4, "Semestre/Ano:", pea.getPeriodoLetivo());
            template.field(5, "Docente:", pea.getDocente());
            // O registro atual guarda objetivos específicos, não o objetivo geral ou as bibliografias.
            template.answer(7, 2, pea.getObjetivos());
            template.answer(8, 2, pea.getConteudos());
            template.answer(9, 3, pea.getEstrategiasEnsino());
            template.answer(10, 3, pea.getAvaliacaoAdaptada());
        });
    }

    public byte[] pei(Pei pei, Aluno aluno) {
        return fill("pei.docx", "Plano Educacional Individualizado (PEI)", template -> {
            template.field(0, "Nome do estudante:", aluno.getNome());
            template.field(1, "Matrícula:", aluno.getMatricula());
            template.field(2, "Curso:", aluno.getCurso());
            template.field(3, "Semestre/Ano:", pei.getPeriodoLetivo());
            template.answer(4, 3, pei.getHistorico());
            template.answer(5, 3, pei.getNecessidadesEspecificas());
            String affinities = pei.getAfinidades() == null ? "" : pei.getAfinidades().stream()
                    .map(item -> value(item.getAfinidade())).filter(item -> !item.isBlank())
                    .reduce((first, next) -> first + "; " + next).orElse("");
            template.answer(6, 2, affinities.isBlank() ? "" : "Interesses/afinidades: " + affinities);
            template.answer(7, 2, pei.getDificuldades());
            template.answer(8, 2, pei.getPropostasAdaptacao());
        });
    }

    public byte[] plano(PlanoAcao plano, Aluno aluno) {
        return fill("plano.docx", "Plano de Ação da CLAI", template -> {
            template.field(0, "Nome do(a) estudante:", aluno.getNome());
            template.field(1, "Matrícula:", aluno.getMatricula());
            template.field(2, "Curso:", aluno.getCurso());
            template.field(7, "E-mail:", aluno.getEmail());
            template.field(8, "Nome do responsável:", plano.getResponsavelNome());
            template.field(9, "Grau de parentesco:", plano.getResponsavelParentesco());
            template.field(10, "Telefone:", plano.getResponsavelContato());
            template.yesNo(12, 0, plano.isPossuiComorbidades());
            template.answer(12, 1, plano.isPossuiComorbidades() ? plano.getComorbidades() : "");
            template.yesNo(12, 3, plano.isUsoMedicacaoContinua());
            template.answer(12, 4, plano.isUsoMedicacaoContinua() ? plano.getMedicacaoContinua() : "");
            template.yesNo(12, 6, !value(plano.getServicosApoio()).isBlank());
            template.answer(12, 7, plano.getServicosApoio());
            template.yesNo(12, 9, !value(plano.getDocumentosComprobatorios()).isBlank());
            template.answer(12, 10, plano.getDocumentosComprobatorios());
            template.answer(13, 10, plano.getNecessidadesEspecificas());
            template.answer(14, 2, plano.getPercursoEducacional());
            template.answer(15, 2, plano.getPrincipaisDemandas());
            template.answer(16, 2, plano.getPropostasIntervencao());
            template.bodyField("Assinatura do(a) coordenador(a) da CLAI:", plano.getAssinaturaCoordenador());
            if (plano.getDataDocumento() != null) template.bodyField("Data:", DATE.format(plano.getDataDocumento()));
            // Identificação sem dados persistidos (ingresso, nascimento, telefone do aluno etc.) permanece vazia.
        });
    }

    private byte[] fill(String filename, String title, Consumer<DocxTemplate> fill) {
        DocxTemplate template = DocxTemplate.open(filename);
        fill.accept(template);
        return converter.convert(template.bytes(), title);
    }

    private void aspects(DocxTemplate template, int row, String group, List<RelatorioAspecto> aspects) {
        if (aspects == null) return;
        List<String> other = new ArrayList<>();
        for (var aspect : aspects) {
            if (!group.equalsIgnoreCase(value(aspect.getGrupo()))) continue;
            String option = value(aspect.getOpcao());
            if (option.isBlank()) continue;
            String description = value(aspect.getDescricaoOutros());
            if (option.equalsIgnoreCase("outros")) {
                if (!description.isBlank()) other.add(description);
                continue;
            }
            if (!template.option(row, option))
                other.add(description.isBlank() ? option : option + ": " + description);
        }
        template.other(row, other);
    }

    private static String value(String text) { return text == null ? "" : text.strip(); }

    private static class Writer implements AutoCloseable {
        private final PDDocument pdf;
        private final PDType0Font font;
        private final String title;
        private PDPageContentStream stream;
        private float y;
        Writer(PDDocument pdf, PDType0Font font, String title) throws IOException {
            this.pdf = pdf; this.font = font; this.title = title; page();
        }
        private void page() throws IOException {
            if (stream != null) stream.close();
            var page = new PDPage(PDRectangle.A4); pdf.addPage(page);
            stream = new PDPageContentStream(pdf, page); y = page.getMediaBox().getHeight() - 48;
            if (pdf.getNumberOfPages() > 1) { draw(title, 10); y -= 10; }
        }
        void space() throws IOException { y -= 10; if (y < 65) page(); }
        void line(String value, float size) throws IOException {
            StringBuilder safe = new StringBuilder();
            value.codePoints().forEach(cp -> {
                if (cp == '\n') safe.append('\n');
                else if (cp == '\t') safe.append("    ");
                else if (!Character.isISOControl(cp)) {
                    String character = new String(Character.toChars(cp));
                    try { font.encode(character); safe.append(character); }
                    catch (IOException | IllegalArgumentException e) { safe.append('?'); }
                }
            });
            float max = PDRectangle.A4.getWidth() - 88;
            for (String paragraph : safe.toString().split("\\R", -1)) {
                StringBuilder row = new StringBuilder();
                for (int cp : paragraph.codePoints().toArray()) {
                    String next = new String(Character.toChars(cp));
                    if (row.length() > 0 && font.getStringWidth(row.toString() + next) / 1000 * size > max) {
                        // Prefere quebrar na última palavra; também suporta palavras maiores que a página.
                        int boundary = row.lastIndexOf(" ");
                        if (boundary > 0) {
                            draw(row.substring(0, boundary), size);
                            row = new StringBuilder(row.substring(boundary + 1));
                        } else { draw(row.toString(), size); row.setLength(0); }
                    }
                    row.append(next);
                }
                draw(row.toString(), size);
            }
        }
        private void draw(String row, float size) throws IOException {
            if (y < 55) page();
            stream.beginText(); stream.setFont(font, size); stream.newLineAtOffset(44, y);
            stream.showText(row); stream.endText(); y -= size + 5;
        }
        @Override public void close() throws IOException { stream.close(); }
    }
}
