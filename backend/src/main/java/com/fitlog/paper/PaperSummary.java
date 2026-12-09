package com.fitlog.paper;

import java.util.List;

/**
 * PubMed 논문 요약 정보(esummary).
 *
 * @param types 출판 유형(Journal Article, Review, Meta-Analysis, Randomized Controlled Trial 등)
 */
public record PaperSummary(
        String pmid,
        String title,
        List<String> authors,
        String journal,
        String pubDate,
        Integer year,
        String doi,
        List<String> types,
        boolean hasAbstract
) {
}
