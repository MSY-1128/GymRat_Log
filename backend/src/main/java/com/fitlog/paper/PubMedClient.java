package com.fitlog.paper;

import com.fitlog.common.ApiException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriBuilder;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * PubMed(NCBI E-utilities) 검색·요약·초록. 키 없이 초당 3건, 키가 있으면 10건까지라 요청 간격을 지킨다.
 * 요청 URL에 키가 실릴 수 있어 URL·원본 예외 메시지는 로그에 남기지 않는다.
 */
@Component
public class PubMedClient {

    private static final Logger log = LoggerFactory.getLogger(PubMedClient.class);
    /** esearch는 retstart + retmax가 10,000을 넘지 못한다 */
    public static final int MAX_RESULTS = 10_000;
    private static final Pattern TAGS = Pattern.compile("<[^>]+>");
    private static final Pattern YEAR = Pattern.compile("(\\d{4})");

    private final RestClient http;
    private final PaperProperties props;
    private final JsonMapper json;
    private final long minIntervalNanos;
    private long lastCall;

    @Autowired
    public PubMedClient(PaperProperties props, JsonMapper json) {
        this(RestClient.builder().requestFactory(requestFactory(props)), props, json);
    }

    /** 테스트에서 MockRestServiceServer를 붙일 수 있도록 builder를 받는다. */
    PubMedClient(RestClient.Builder builder, PaperProperties props, JsonMapper json) {
        this.http = builder.baseUrl(props.baseUrl()).build();
        this.props = props;
        this.json = json;
        this.minIntervalNanos = (props.hasKey() ? 110 : 350) * 1_000_000L;
    }

    private static JdkClientHttpRequestFactory requestFactory(PaperProperties props) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(props.connectTimeout())
                .followRedirects(HttpClient.Redirect.NORMAL).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(props.readTimeout());
        return factory;
    }

    /** 검색 결과 수와 PMID 목록. */
    public SearchResult search(String term, int start, int size, PaperSort sort) {
        Map<String, Object> root = getJson("esearch", b -> common(b.path("/esearch.fcgi"))
                .queryParam("term", "{term}")
                .queryParam("retstart", start)
                .queryParam("retmax", size)
                .queryParam("sort", sort.pubmed())
                .queryParam("retmode", "json")
                .build(Map.of("term", term)));
        Map<String, Object> result = asMap(root.get("esearchresult"));
        if (result == null || result.get("ERROR") != null) {
            log.warn("PubMed esearch error: {}", result == null ? "no result" : result.get("ERROR"));
            throw unavailable();
        }
        int count = parseInt(result.get("count"));
        List<String> ids = result.get("idlist") instanceof List<?> l
                ? l.stream().map(String::valueOf).toList() : List.of();
        return new SearchResult(count, ids);
    }

    /** PMID 순서대로 요약 정보. 없는 ID는 빠진다. */
    public List<PaperSummary> summaries(List<String> pmids) {
        if (pmids.isEmpty()) {
            return List.of();
        }
        Map<String, Object> root = getJson("esummary", b -> common(b.path("/esummary.fcgi"))
                .queryParam("id", String.join(",", pmids))
                .queryParam("retmode", "json")
                .build());
        Map<String, Object> result = asMap(root.get("result"));
        if (result == null) {
            throw unavailable();
        }
        List<PaperSummary> out = new ArrayList<>();
        for (String id : pmids) {
            Map<String, Object> doc = asMap(result.get(id));
            if (doc == null || doc.get("error") != null || text(doc.get("title")) == null) {
                continue;
            }
            out.add(summary(id, doc));
        }
        return out;
    }

    static PaperSummary summary(String id, Map<String, Object> doc) {
        List<String> authors = doc.get("authors") instanceof List<?> l ? l.stream()
                .map(PubMedClient::asMap).filter(java.util.Objects::nonNull)
                .map(a -> text(a.get("name"))).filter(java.util.Objects::nonNull).toList() : List.of();
        String doi = null;
        if (doc.get("articleids") instanceof List<?> l) {
            for (Object o : l) {
                Map<String, Object> a = asMap(o);
                if (a != null && "doi".equals(a.get("idtype"))) {
                    doi = text(a.get("value"));
                }
            }
        }
        List<String> types = doc.get("pubtype") instanceof List<?> l
                ? l.stream().map(String::valueOf).toList() : List.of();
        boolean hasAbstract = doc.get("attributes") instanceof List<?> l && l.contains("Has Abstract");
        String pubDate = text(doc.get("pubdate"));
        String sort = text(doc.get("sortpubdate"));
        Integer year = null;
        Matcher m = YEAR.matcher(sort != null ? sort : pubDate != null ? pubDate : "");
        if (m.find()) {
            year = Integer.parseInt(m.group(1));
        }
        return new PaperSummary(id, clean(text(doc.get("title"))), authors, text(doc.get("source")), pubDate, year,
                doi, types, hasAbstract);
    }

    /** 초록(구획별: 배경·방법·결과·결론 등). 없으면 빈 목록. */
    public List<AbstractSection> abstractOf(String pmid) {
        String body = get("efetch", b -> common(b.path("/efetch.fcgi"))
                .queryParam("id", pmid)
                .queryParam("retmode", "xml")
                .build(), MediaType.APPLICATION_XML);
        try {
            Document doc = parser().parse(new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
            NodeList nodes = doc.getElementsByTagName("AbstractText");
            List<AbstractSection> out = new ArrayList<>();
            for (int i = 0; i < nodes.getLength(); i++) {
                Element e = (Element) nodes.item(i);
                // 다른 언어 초록(OtherAbstract)은 빼고 본 초록만
                if (e.getParentNode() instanceof Element p && "OtherAbstract".equals(p.getTagName())) {
                    continue;
                }
                String text = clean(e.getTextContent());
                if (text != null) {
                    String label = e.getAttribute("Label");
                    out.add(new AbstractSection(label == null || label.isBlank() ? null : label, text));
                }
            }
            return out;
        } catch (Exception e) {
            log.warn("PubMed efetch parse failed: {}", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    /** XXE 방지: 외부 DTD·엔티티를 읽지 않는다(PubMed XML은 DOCTYPE 선언이 있어 선언 자체는 허용). */
    private static DocumentBuilder parser() throws Exception {
        DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
        f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        f.setFeature("http://xml.org/sax/features/external-general-entities", false);
        f.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        f.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        f.setXIncludeAware(false);
        f.setExpandEntityReferences(false);
        f.setNamespaceAware(false);
        return f.newDocumentBuilder();
    }

    private UriBuilder common(UriBuilder b) {
        b.queryParam("db", "pubmed").queryParam("tool", props.tool());
        if (props.hasKey()) {
            b.queryParam("api_key", props.apiKey().strip());
        }
        return b;
    }

    private Map<String, Object> getJson(String what, java.util.function.Function<UriBuilder, java.net.URI> uri) {
        String body = get(what, uri, MediaType.APPLICATION_JSON);
        try {
            Map<String, Object> root = asMap(json.readValue(body, Map.class));
            if (root == null) {
                throw unavailable();
            }
            return root;
        } catch (JacksonException e) {
            log.warn("PubMed {} non-JSON response", what);
            throw unavailable();
        }
    }

    private String get(String what, java.util.function.Function<UriBuilder, java.net.URI> uri, MediaType accept) {
        throttle();
        try {
            Response res = http.get().uri(uri).accept(accept)
                    .exchange((req, r) -> new Response(r.getStatusCode().value(), readBody(r.getBody())));
            if (res.status() == 429) {
                log.warn("PubMed {} rate limited", what);
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "PUBMED_BUSY",
                        "논문 검색 요청이 많아요. 잠시 후 다시 시도해 주세요.");
            }
            if (res.status() != 200) {
                log.warn("PubMed {} error: status={}", what, res.status());
                throw unavailable();
            }
            return res.body();
        } catch (RestClientException e) {
            log.warn("PubMed {} request failed: {}", what, e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    /** NCBI 요청 간격(키 없음 초당 3건) */
    private void throttle() {
        long wait;
        synchronized (this) {
            long now = System.nanoTime();
            long next = lastCall + minIntervalNanos;
            wait = Math.max(0, next - now);
            lastCall = now + wait;
        }
        if (wait > 0) {
            try {
                Thread.sleep(wait / 1_000_000L, (int) (wait % 1_000_000L));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw unavailable();
            }
        }
    }

    /** 제목·초록의 태그(<i> 등)와 겹친 공백을 정리한다. */
    static String clean(String s) {
        if (s == null) {
            return null;
        }
        String t = TAGS.matcher(s).replaceAll("").replaceAll("\\s+", " ").strip();
        return t.isEmpty() ? null : t;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object o) {
        return o instanceof Map<?, ?> m ? (Map<String, Object>) m : null;
    }

    private static String text(Object o) {
        if (o == null) {
            return null;
        }
        String s = String.valueOf(o).strip();
        return s.isEmpty() ? null : s;
    }

    private static int parseInt(Object o) {
        try {
            return Integer.parseInt(String.valueOf(o));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String readBody(InputStream in) throws IOException {
        return in == null ? "" : new String(in.readAllBytes(), StandardCharsets.UTF_8);
    }

    static ApiException unavailable() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "PUBMED_UNAVAILABLE",
                "PubMed에서 논문을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.");
    }

    public record SearchResult(int count, List<String> pmids) {
    }

    public record AbstractSection(String label, String text) {
    }

    private record Response(int status, String body) {
    }

}
