package com.fitlog.paper;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

/** 사용자가 스크랩(저장)한 논문. 외부 API 없이 다시 볼 수 있도록 서지 정보를 함께 저장한다. */
@Entity
@Table(name = "paper_scrap")
@IdClass(PaperScrap.Key.class)
public class PaperScrap {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Id
    @Column(length = 20)
    private String pmid;

    @Column(nullable = false, length = 1000)
    private String title;

    @Column(length = 1000)
    private String authors;

    @Column(length = 300)
    private String journal;

    @Column(name = "pub_date", length = 40)
    private String pubDate;

    @Column(name = "pub_year")
    private Integer year;

    @Column(length = 200)
    private String doi;

    /** 출판 유형을 '|'로 이어 저장 */
    @Column(name = "publication_types", length = 500)
    private String types;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private PaperCategory category;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected PaperScrap() {
    }

    PaperScrap(Long userId, PaperSummary s, PaperCategory category, Instant now) {
        this.userId = userId;
        this.pmid = s.pmid();
        this.title = cut(s.title(), 1000);
        this.authors = cut(String.join(", ", s.authors()), 1000);
        this.journal = cut(s.journal(), 300);
        this.pubDate = cut(s.pubDate(), 40);
        this.year = s.year();
        this.doi = cut(s.doi(), 200);
        this.types = cut(String.join("|", s.types()), 500);
        this.category = category;
        this.createdAt = now;
    }

    private static String cut(String s, int max) {
        return s == null ? null : s.length() <= max ? s : s.substring(0, max);
    }

    PaperSummary summary() {
        List<String> a = authors == null || authors.isBlank() ? List.of() : Arrays.asList(authors.split(", "));
        List<String> t = types == null || types.isBlank() ? List.of() : Arrays.asList(types.split("\\|"));
        return new PaperSummary(pmid, title, a, journal, pubDate, year, doi, t, true);
    }

    String getPmid() {
        return pmid;
    }

    PaperCategory getCategory() {
        return category;
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    public record Key(Long userId, String pmid) implements Serializable {
        public Key() {
            this(null, null);
        }
    }
}
