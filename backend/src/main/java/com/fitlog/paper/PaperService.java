package com.fitlog.paper;

import com.fitlog.common.ApiException;
import com.fitlog.paper.PubMedClient.AbstractSection;
import com.fitlog.paper.PubMedClient.SearchResult;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 논문 탭: PubMed 분야별 검색·초록과 사용자별 스크랩. 외부 호출은 메모리 캐시로 줄인다. */
@Service
public class PaperService {

    static final int PAGE_SIZE = 10;
    private static final Pattern PMID = Pattern.compile("^\\d{1,12}$");

    private final PubMedClient client;
    private final PaperScrapRepository scraps;
    private final Clock clock;
    private final TtlCache<String, SearchResult> searchCache;
    private final TtlCache<String, PaperSummary> summaryCache;
    private final TtlCache<String, List<AbstractSection>> abstractCache;

    public PaperService(PubMedClient client, PaperScrapRepository scraps) {
        this.client = client;
        this.scraps = scraps;
        this.clock = Clock.systemUTC();
        this.searchCache = new TtlCache<>(300, Duration.ofMinutes(10), clock);
        this.summaryCache = new TtlCache<>(3000, Duration.ofHours(24), clock);
        this.abstractCache = new TtlCache<>(500, Duration.ofHours(24), clock);
    }

    public PaperPage search(Long userId, PaperCategory category, String q, int page, PaperSort sort,
                            PaperEvidence evidence, boolean freeFullText) {
        int maxPages = PubMedClient.MAX_RESULTS / PAGE_SIZE;
        if (page < 0 || page >= maxPages) {
            throw ApiException.validation("page", "0~" + (maxPages - 1) + " 사이여야 합니다.");
        }
        String translated = PaperQuery.translate(q);
        String term = PaperQuery.term(category, translated, evidence, freeFullText);
        int start = page * PAGE_SIZE;
        String key = term + "|" + start + "|" + sort;
        SearchResult found = searchCache.get(key).orElseGet(() -> {
            SearchResult r = client.search(term, start, PAGE_SIZE, sort);
            searchCache.put(key, r);
            return r;
        });
        List<PaperSummary> summaries = summaries(found.pmids());
        Set<String> mine = summaries.isEmpty() ? Set.of()
                : scraps.findScrapped(userId, summaries.stream().map(PaperSummary::pmid).toList());
        List<PaperResponse> items = summaries.stream()
                .map(s -> PaperResponse.of(s, mine.contains(s.pmid()), category, null)).toList();
        int reachable = Math.min(found.count(), PubMedClient.MAX_RESULTS);
        int totalPages = Math.max(1, (reachable + PAGE_SIZE - 1) / PAGE_SIZE);
        String original = q == null ? "" : q.strip();
        String searchedAs = PaperQuery.hasHangul(original) && !translated.equals(original) ? translated : null;
        return new PaperPage(items, page, PAGE_SIZE, found.count(), totalPages, searchedAs);
    }

    /** 캐시에 없는 것만 PubMed에서 가져온다(순서 유지). */
    private List<PaperSummary> summaries(List<String> pmids) {
        Map<String, PaperSummary> got = new HashMap<>();
        List<String> missing = new ArrayList<>();
        for (String id : pmids) {
            summaryCache.get(id).ifPresentOrElse(s -> got.put(id, s), () -> missing.add(id));
        }
        for (PaperSummary s : client.summaries(missing)) {
            summaryCache.put(s.pmid(), s);
            got.put(s.pmid(), s);
        }
        return pmids.stream().map(got::get).filter(java.util.Objects::nonNull).toList();
    }

    public List<AbstractSection> abstractOf(String pmid) {
        check(pmid);
        return abstractCache.get(pmid).orElseGet(() -> {
            List<AbstractSection> a = client.abstractOf(pmid);
            abstractCache.put(pmid, a);
            return a;
        });
    }

    @Transactional(readOnly = true)
    public List<PaperResponse> scraps(Long userId) {
        return scraps.findMine(userId).stream()
                .map(s -> PaperResponse.of(s.summary(), true, s.getCategory(), s.getCreatedAt())).toList();
    }

    /** 스크랩. 서지 정보는 클라이언트가 아니라 PubMed에서 받아 저장한다. 이미 했으면 그대로. */
    public PaperResponse scrap(Long userId, String pmid, PaperCategory category) {
        check(pmid);
        var existing = scraps.findById(new PaperScrap.Key(userId, pmid));
        if (existing.isPresent()) {
            PaperScrap s = existing.get();
            return PaperResponse.of(s.summary(), true, s.getCategory(), s.getCreatedAt());
        }
        PaperSummary summary = summaries(List.of(pmid)).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("논문"));
        PaperScrap saved = scraps.save(new PaperScrap(userId, summary, category, clock.instant()));
        return PaperResponse.of(summary, true, category, saved.getCreatedAt());
    }

    @Transactional
    public void unscrap(Long userId, String pmid) {
        check(pmid);
        if (scraps.remove(userId, pmid) == 0) {
            throw ApiException.notFound("스크랩한 논문");
        }
    }

    private static void check(String pmid) {
        if (pmid == null || !PMID.matcher(pmid).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "논문 번호(PMID)가 올바르지 않아요.");
        }
    }
}
