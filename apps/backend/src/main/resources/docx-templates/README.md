# Modelos originais dos documentos CLAI

Estes quatro DOCX são cópias sem alterações dos arquivos fornecidos pelo usuário:

| Recurso | Arquivo original | SHA-256 |
| --- | --- | --- |
| `relatorio.docx` | ANEXO V - Relatório de Acompanhamento Individualizado.docx | `01c080f9877651159b50856d663e40179b65e349f9001d6e74274a089c159d9d` |
| `pea.docx` | ANEXO III - PLANO DE ENSINO ADAPTADO.docx | `1fdca952a6f64a086dee0a7856f75119b575fa1af7e505123ee7fb7f57975a29` |
| `pei.docx` | ANEXO III - PEI.docx | `92300b876ed5417237c041b0a88e173afc1ccc64121a566c362615c3773ced85` |
| `plano.docx` | ANEXO II - Plano de Ação da CLAI.docx | `65f26f992081e5cf133d9a904dc37abea7c0d7428dbc03afef14da382a9d503f` |

`PdfService` mapeia os dados do registro para os campos de cada modelo. `DocxTemplate` preenche uma cópia em memória, editando apenas textos de `word/document.xml`. Os outros componentes do DOCX são preservados byte a byte, incluindo estilos, fontes, relacionamentos e configurações. Tabelas, margens, instruções, campos opcionais vazios e assinaturas do modelo são mantidos. O PEI original inclui uma quarta página de linhas de assinatura.

`DocxPdfConverter` converte o DOCX preenchido com LibreOffice Writer, sem reduzir o formulário nem desenhar dados sobre uma página PDF. Textos extensos crescem nas próprias células e podem acrescentar páginas. Cada conversão tem arquivos e perfil temporários próprios, removidos ao final, limite de execução de 60 segundos e no máximo duas conversões simultâneas.

O Dockerfile inclui Writer e as fontes Carlito e Liberation. Para execução nativa, configure `LIBREOFFICE_PATH` apenas no processo que inicia o backend, apontando para `soffice.com` no Windows ou `soffice` no Linux. Uma instalação convencional do LibreOffice também é detectada. As fontes Calibri do modelo são mantidas no DOCX; no Linux, Carlito é usada como substituta com métricas compatíveis. Os executáveis não fazem parte deste repositório.
