package com.projetoCLAI.documento;

import org.junit.jupiter.api.Test;
import org.w3c.dom.Document;
import org.w3c.dom.Element;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.junit.jupiter.api.Assertions.*;

class DocxTemplateTests {
    private static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

    @Test void preenchimentoPreservaOsQuatroPacotesAsMargensETabelasOriginais() throws Exception {
        for (String type : new String[]{"relatorio", "pea", "pei", "plano"}) {
            byte[] source;
            try (var input = getClass().getResourceAsStream("/docx-templates/" + type + ".docx")) {
                assertNotNull(input); source = input.readAllBytes();
            }
            DocxTemplate template = DocxTemplate.open(type + ".docx");
            template.field(0, type.equals("plano") ? "Nome do(a) estudante:" : "Nome do estudante:", "Ana <Inclusão> & João");
            if (type.equals("plano")) template.answer(14, 2, "Percurso\nSegunda linha preservada");
            else if (type.equals("pei")) template.answer(4, 3, "Histórico\nSegunda linha preservada");
            else if (type.equals("pea")) template.answer(7, 2, "Objetivos\nSegunda linha preservada");
            else template.answer(10, 1, "Avanços\nSegunda linha preservada");

            Map<String, byte[]> original = unzip(source), filled = unzip(template.bytes());
            assertEquals(original.keySet(), filled.keySet(), type);
            for (var entry : original.entrySet())
                if (!entry.getKey().equals("word/document.xml"))
                    assertArrayEquals(entry.getValue(), filled.get(entry.getKey()), type + ": " + entry.getKey());

            Document before = xml(original.get("word/document.xml")), after = xml(filled.get("word/document.xml"));
            for (String name : new String[]{"sectPr", "tblPr", "tblGrid", "trPr", "tcPr", "pPr"}) {
                var expected = before.getElementsByTagNameNS(W, name);
                var actual = after.getElementsByTagNameNS(W, name);
                assertEquals(expected.getLength(), actual.getLength(), type + ": " + name);
                for (int i = 0; i < expected.getLength(); i++)
                    assertTrue(expected.item(i).isEqualNode(actual.item(i)), type + ": " + name + " " + i);
            }
            var originalParagraphs = before.getElementsByTagNameNS(W, "p");
            var filledParagraphs = after.getElementsByTagNameNS(W, "p");
            assertEquals(originalParagraphs.getLength(), filledParagraphs.getLength());
            for (int p = 0; p < originalParagraphs.getLength(); p++) {
                var sourceRuns = ((Element) originalParagraphs.item(p)).getElementsByTagNameNS(W, "r");
                var filledRuns = ((Element) filledParagraphs.item(p)).getElementsByTagNameNS(W, "r");
                assertTrue(filledRuns.getLength() >= sourceRuns.getLength());
                for (int r = 0; r < sourceRuns.getLength(); r++) {
                    var sourceProperties = ((Element) sourceRuns.item(r)).getElementsByTagNameNS(W, "rPr");
                    var filledProperties = ((Element) filledRuns.item(r)).getElementsByTagNameNS(W, "rPr");
                    assertEquals(sourceProperties.getLength(), filledProperties.getLength());
                    if (sourceProperties.getLength() > 0) assertTrue(sourceProperties.item(0).isEqualNode(filledProperties.item(0)));
                }
            }
            Element page = (Element) after.getElementsByTagNameNS(W, "pgSz").item(0);
            assertEquals("11906", page.getAttributeNS(W, "w"));
            assertEquals("16838", page.getAttributeNS(W, "h"));
            assertTrue(after.getDocumentElement().getTextContent().contains("Ana <Inclusão> & João"));
            assertTrue(after.getDocumentElement().getTextContent().contains("Segunda linha preservada"));
        }
    }

    @Test void marcaMultiplasOpcoesSemAlterarOsRotulosOuPerderDescricoes() throws Exception {
        DocxTemplate template = DocxTemplate.open("relatorio.docx");
        assertTrue(template.option(7, "socializado"));
        assertTrue(template.option(7, "agressivo"));
        assertTrue(template.option(7, "afetivo"));
        template.other(7, java.util.List.of("Opção atual do formulário", "Descrição <completa> & literal"));
        String text = xml(unzip(template.bytes()).get("word/document.xml")).getDocumentElement().getTextContent();
        assertEquals(4, text.split("\\( X \\)", -1).length - 1);
        assertTrue(text.contains("afetivo")); assertTrue(text.contains("agressivo")); assertTrue(text.contains("socializado"));
        assertTrue(text.contains("Opção atual do formulário; Descrição <completa> & literal"));
    }

    private static Map<String, byte[]> unzip(byte[] bytes) throws Exception {
        Map<String, byte[]> parts = new LinkedHashMap<>();
        try (var zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null; ) parts.put(entry.getName(), zip.readAllBytes());
        }
        return parts;
    }

    private static Document xml(byte[] bytes) throws Exception {
        var factory = DocumentBuilderFactory.newInstance(); factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return factory.newDocumentBuilder().parse(new ByteArrayInputStream(bytes));
    }
}
