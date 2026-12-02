package com.projetoCLAI.atendimento;

import com.projetoCLAI.atendimento.atendimentoDTO.HistoricoAtendimentoDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

@Service
@RequiredArgsConstructor
public class AtendimentoService {

	private final AtendimentoRepository atendimentoRepository;

	public List<HistoricoAtendimentoDTO> consultarHistorico(
			String matricula, String q, LocalDate inicio, LocalDate fim, String ordem) {
		if (inicio != null && fim != null && fim.isBefore(inicio)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					"A data final deve ser igual ou posterior à data inicial.");
		}
		if (!"asc".equals(ordem) && !"desc".equals(ordem)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					"A ordenação deve ser 'asc' ou 'desc'.");
		}

		String busca = normalizar(q).trim();
		String dataInicio = inicio == null ? null : inicio.toString();
		String dataFim = fim == null ? null : fim.toString();
		Comparator<Atendimento> comparador = Comparator.comparing(Atendimento::getData)
				.thenComparing(Atendimento::getHora);
		if ("desc".equals(ordem)) {
			comparador = comparador.reversed();
		}

		return atendimentoRepository.findByAlunoMatricula(matricula).stream()
				.filter(item -> dataInicio == null || item.getData().compareTo(dataInicio) >= 0)
				.filter(item -> dataFim == null || item.getData().compareTo(dataFim) <= 0)
				.filter(item -> busca.isEmpty()
						|| normalizar(item.getObservacoes()).contains(busca)
						|| normalizar(item.getProfissional()).contains(busca)
						|| normalizar(nomeDocumento(item.getDocumentoUrl())).contains(busca))
				.sorted(comparador)
				.map(HistoricoAtendimentoDTO::new)
				.toList();
	}

	public Page<HistoricoAtendimentoDTO> consultarPagina(
			String matricula, String q, LocalDate inicio, LocalDate fim, String ordem, int page, int size) {
		if (page < 0 || size < 1 || size > 100 || (!"asc".equals(ordem) && !"desc".equals(ordem))
				|| (inicio != null && fim != null && fim.isBefore(inicio))) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confira a paginação, o período e a ordenação.");
		}
		String busca = normalizar(q).trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
		Specification<Atendimento> filtro = (root, query, cb) -> {
			var condicoes = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
			condicoes.add(cb.equal(root.get("aluno").get("matricula"), matricula));
			if (inicio != null) condicoes.add(cb.greaterThanOrEqualTo(root.get("data"), inicio));
			if (fim != null) condicoes.add(cb.lessThanOrEqualTo(root.get("data"), fim));
			if (!busca.isEmpty()) condicoes.add(cb.like(root.get("busca"), "%" + busca + "%", '\\'));
			return cb.and(condicoes.toArray(jakarta.persistence.criteria.Predicate[]::new));
		};
		Sort sort = Sort.by(Sort.Direction.fromString(ordem), "data", "hora", "idAtendimento");
		return atendimentoRepository.findAll(filtro, PageRequest.of(page, size, sort)).map(HistoricoAtendimentoDTO::new);
	}

	static String normalizar(String texto) {
		return texto == null ? "" : Normalizer.normalize(texto, Normalizer.Form.NFD)
				.replaceAll("\\p{M}+", "")
				.toLowerCase(Locale.ROOT);
	}

	static String nomeDocumento(String caminho) {
		if (caminho == null) {
			return "";
		}
		String normalizado = caminho.replace('\\', '/');
		return normalizado.substring(normalizado.lastIndexOf('/') + 1)
				.replaceFirst("^[0-9a-fA-F-]{36}_", "");
	}
}
