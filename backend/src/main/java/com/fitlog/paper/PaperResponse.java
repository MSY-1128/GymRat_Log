package com.fitlog.paper;

import java.time.Instant;
import java.util.List;

/**
 * 논문 한 편.
 *
 * @param authors     앞 저자 최대 3명
 * @param authorCount 전체 저자 수
 * @param tags        연구 종류: META_ANALYSIS · SYSTEMATIC_REVIEW · REVIEW · RCT · CLINICAL_TRIAL · GUIDELINE
 * @param url         PubMed 논문 페이지
 * @param scrappedAt  스크랩한 때(안 했으면 null)
 */
public record PaperResponse(
        String pmid,
        String title,
        List<String> authors,
        int authorCount,
        String journal,
        String pubDate,
        Integer year,
        String doi,
        List<String> tags,
        boolean hasAbstract,
        String url,
        boolean scrapped,
        PaperCategory category,
        Instant scrappedAt
) {

    static PaperResponse of(PaperSummary s, boolean scrapped, PaperCategory category, Instant scrappedAt) {
        return new PaperResponse(s.pmid(), s.title(), s.authors().stream().limit(3).toList(), s.authors().size(),
                s.journal(), s.pubDate(), s.year(), s.doi(), tags(s.types()), s.hasAbstract(),
                "https://pubmed.ncbi.nlm.nih.gov/" + s.pmid() + "/", scrapped, category, scrappedAt);
    }

    static List<String> tags(List<String> types) {
        return types.stream().map(t -> switch (t) {
            case "Meta-Analysis" -> "META_ANALYSIS";
            case "Systematic Review" -> "SYSTEMATIC_REVIEW";
            case "Review" -> "REVIEW";
            case "Randomized Controlled Trial" -> "RCT";
            case "Clinical Trial" -> "CLINICAL_TRIAL";
            case "Practice Guideline", "Guideline" -> "GUIDELINE";
            default -> null;
        }).filter(java.util.Objects::nonNull).distinct().toList();
    }
}
