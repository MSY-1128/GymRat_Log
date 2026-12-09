package com.fitlog.paper;

/** RECENT: 최신순(출판일) · RELEVANCE: 관련도순 */
public enum PaperSort {
    RECENT("pub_date"),
    RELEVANCE("relevance");

    private final String pubmed;

    PaperSort(String pubmed) {
        this.pubmed = pubmed;
    }

    String pubmed() {
        return pubmed;
    }
}
