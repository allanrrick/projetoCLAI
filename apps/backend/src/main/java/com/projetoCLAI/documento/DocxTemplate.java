package com.projetoCLAI.documento;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Edits only text in the original DOCX; all other package parts are retained verbatim. */
final class DocxTemplate {
    private static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private static final Pattern CHECKBOX = Pattern.compile("\\(\\s*[Xx]?\\s*\\)");
    private final Map<String, byte[]> parts = new LinkedHashMap<>();
    private final Document document;
    private final Element body;
    private final List<Element> rows;

    private DocxTemplate(byte[] template) throws Exception {
        try (var zip = new ZipInputStream(new ByteArrayInputStream(template))) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null; )
                parts.put(entry.getName(), zip.readAllBytes());
        }
        var factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        document = factory.newDocumentBuilder().parse(new ByteArrayInputStream(parts.get("word/document.xml")));
        body = children(document.getDocumentElement(), "body").getFirst();
        rows = children(children(body, "tbl").getFirst(), "tr");
    }

    static DocxTemplate open(String filename) {
        try (var input = DocxTemplate.class.getResourceAsStream("/docx-templates/" + filename)) {
            if (input == null) throw new IOException("Modelo DOCX não encontrado: " + filename);
            return new DocxTemplate(input.readAllBytes());
        } catch (Exception exception) {
            throw new IllegalStateException("Não foi possível abrir o modelo DOCX.", exception);
        }
    }

    void field(int row, String label, String value) {
        Element paragraph = paragraphs(row).getFirst();
        if (!normalize(text(paragraph)).startsWith(normalize(label)))
            throw new IllegalStateException("O campo do modelo DOCX não corresponde ao mapeamento: " + label);
        if (!blank(value)) append(paragraph, " " + value.strip());
    }

    void answer(int row, int paragraphIndex, String value) {
        if (blank(value)) return;
        Element paragraph = paragraphs(row).get(paragraphIndex);
        if (!text(paragraph).isBlank()) throw new IllegalStateException("O espaço de resposta do modelo DOCX foi alterado.");
        append(paragraph, value.strip());
    }

    void bodyField(String label, String value) {
        if (blank(value)) return;
        Element paragraph = children(body, "p").stream()
                .filter(item -> text(item).startsWith(label)).findFirst()
                .orElseThrow(() -> new IllegalStateException("Campo ausente no modelo DOCX: " + label));
        String original = text(paragraph);
        if (original.length() > label.length()) replace(paragraph, label.length(), original.length(), " " + value.strip());
        else append(paragraph, " " + value.strip());
    }

    boolean option(int row, int paragraphIndex, String option) {
        Element paragraph = paragraphs(row).get(paragraphIndex);
        String original = text(paragraph);
        var matches = CHECKBOX.matcher(original).results().toList();
        for (int i = 0; i < matches.size(); i++) {
            var match = matches.get(i);
            int end = i + 1 < matches.size() ? matches.get(i + 1).start() : original.length();
            String label = original.substring(match.end(), end).strip().replaceFirst(":.*$", "");
            if (normalize(label).equals(normalize(option))) {
                replace(paragraph, match.start(), match.end(), "( X )");
                return true;
            }
        }
        return false;
    }

    boolean option(int row, String option) {
        List<Element> paragraphs = paragraphs(row);
        for (int i = 0; i < paragraphs.size(); i++)
            if (option(row, i, option)) return true;
        return false;
    }

    void other(int row, List<String> values) {
        if (values.isEmpty()) return;
        Element paragraph = paragraphs(row).stream().filter(p -> normalize(text(p)).contains("outros:"))
                .findFirst().orElseThrow(() -> new IllegalStateException("Campo outros ausente no modelo DOCX."));
        String original = text(paragraph);
        int colon = original.indexOf(':');
        replace(paragraph, colon + 1, original.length(), " " + String.join("; ", values));
        option(row, "outros");
    }

    void yesNo(int row, int paragraphIndex, boolean yes) {
        Element paragraph = paragraphs(row).get(paragraphIndex);
        String original = text(paragraph);
        String label = yes ? "Sim" : "Não";
        int labelIndex = original.indexOf(label);
        var match = CHECKBOX.matcher(original);
        if (labelIndex < 0 || !match.find(labelIndex + label.length()))
            throw new IllegalStateException("Opções Sim/Não ausentes no modelo DOCX.");
        replace(paragraph, match.start(), match.end(), "( X )");
    }

    byte[] bytes() {
        try (var xml = new ByteArrayOutputStream(); var output = new ByteArrayOutputStream()) {
            var factory = TransformerFactory.newInstance();
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
            var transformer = factory.newTransformer();
            transformer.setOutputProperty(OutputKeys.ENCODING, "UTF-8");
            transformer.setOutputProperty(OutputKeys.STANDALONE, "yes");
            transformer.transform(new DOMSource(document), new StreamResult(xml));
            try (var zip = new ZipOutputStream(output)) {
                for (var part : parts.entrySet()) {
                    zip.putNextEntry(new ZipEntry(part.getKey()));
                    zip.write(part.getKey().equals("word/document.xml") ? xml.toByteArray() : part.getValue());
                    zip.closeEntry();
                }
            }
            return output.toByteArray();
        } catch (Exception exception) {
            throw new IllegalStateException("Não foi possível preencher o modelo DOCX.", exception);
        }
    }

    private List<Element> paragraphs(int row) {
        return children(children(rows.get(row), "tc").getFirst(), "p");
    }

    private void append(Element paragraph, String value) {
        List<Element> existing = children(paragraph, "r");
        Element run = document.createElementNS(W, "w:r");
        if (!existing.isEmpty()) {
            List<Element> properties = children(existing.getLast(), "rPr");
            if (!properties.isEmpty()) run.appendChild(properties.getFirst().cloneNode(true));
        }
        String[] lines = value.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
            if (i > 0) run.appendChild(document.createElementNS(W, "w:br"));
            Element text = document.createElementNS(W, "w:t");
            text.setAttributeNS(XMLConstants.XML_NS_URI, "xml:space", "preserve");
            text.setTextContent(lines[i]);
            run.appendChild(text);
        }
        paragraph.appendChild(run);
    }

    private static void replace(Element paragraph, int start, int end, String replacement) {
        var nodes = paragraph.getElementsByTagNameNS(W, "t");
        int position = 0;
        boolean inserted = false;
        for (int i = 0; i < nodes.getLength(); i++) {
            Element node = (Element) nodes.item(i);
            String original = node.getTextContent();
            int nodeEnd = position + original.length();
            if (start < nodeEnd && end > position) {
                int from = Math.max(0, start - position);
                int to = Math.min(original.length(), end - position);
                node.setTextContent(original.substring(0, from) + (inserted ? "" : replacement) + original.substring(to));
                node.setAttributeNS(XMLConstants.XML_NS_URI, "xml:space", "preserve");
                inserted = true;
            }
            position = nodeEnd;
        }
        if (!inserted) throw new IllegalStateException("Trecho de texto ausente no modelo DOCX.");
    }

    private static String text(Element element) {
        var nodes = element.getElementsByTagNameNS(W, "t");
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < nodes.getLength(); i++) result.append(nodes.item(i).getTextContent());
        return result.toString();
    }

    private static List<Element> children(Element parent, String name) {
        List<Element> result = new ArrayList<>();
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling())
            if (node instanceof Element element && W.equals(element.getNamespaceURI()) && name.equals(element.getLocalName()))
                result.add(element);
        return result;
    }

    private static boolean blank(String value) { return value == null || value.isBlank(); }
    private static String normalize(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").strip().toLowerCase(Locale.ROOT);
    }
}
