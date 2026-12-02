package com.projetoCLAI.relatorio.service;

import com.projetoCLAI.atendimento.FileStorageService;
import com.projetoCLAI.relatorio.RelatorioDocumento;
import com.projetoCLAI.relatorio.repository.RelatorioAcompanhamentoRepository;
import com.projetoCLAI.relatorio.repository.RelatorioDocumentoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RelatorioDocumentoService {
    private final RelatorioAcompanhamentoRepository relatorios;
    private final RelatorioDocumentoRepository documentos;
    private final FileStorageService storage;

    @Transactional
    public List<RelatorioDocumento> anexar(Long id, List<MultipartFile> arquivos) {
        var relatorio = relatorios.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relatório não encontrado."));
        if (arquivos == null || arquivos.isEmpty() || arquivos.size() > 5) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecione de 1 a 5 documentos por envio.");
        }
        arquivos.forEach(storage::tipoValidado);
        List<String> salvos = new ArrayList<>();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) salvos.forEach(storage::apagar);
            }
        });
        List<RelatorioDocumento> resultado = new ArrayList<>();
        for (var arquivo : arquivos) {
            String nome = storage.salvarFicheiro(arquivo);
            salvos.add(nome);
            var documento = new RelatorioDocumento();
            documento.setRelatorio(relatorio);
            documento.setNome(storage.nomeOriginal(arquivo));
            documento.setArquivo(nome);
            documento.setTipo(storage.tipoValidado(arquivo));
            documento.setTamanho(arquivo.getSize());
            resultado.add(documentos.save(documento));
        }
        return resultado;
    }

    @Transactional(readOnly = true)
    public RelatorioDocumento buscar(Long idRelatorio, Long idDocumento) {
        return documentos.findByIdAndRelatorioId(idDocumento, idRelatorio)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Documento não encontrado neste relatório."));
    }
}
