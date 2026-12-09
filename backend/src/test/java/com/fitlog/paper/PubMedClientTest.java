package com.fitlog.paper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fitlog.common.ApiException;
import com.fitlog.paper.PubMedClient.AbstractSection;
import com.fitlog.paper.PubMedClient.SearchResult;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

/** NCBI E-utilities 응답 처리. 응답 예시는 실제 PubMed(2026-12) 응답 형태를 줄인 것. */
class PubMedClientTest {

    private MockRestServiceServer server;

    private PubMedClient client(String key) {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        PaperProperties props = new PaperProperties(key, "https://eutils.example.test/entrez/eutils", "fitlog",
                Duration.ofSeconds(1), Duration.ofSeconds(1));
        return new PubMedClient(builder, props, JsonMapper.builder().build());
    }

    @Test
    void searchSendsTermPagingAndSortWithoutKey() {
        PubMedClient c = client(null);
        server.expect(method(HttpMethod.GET))
                .andExpect(requestTo(allOf(
                        containsString("/esearch.fcgi?"),
                        containsString("db=pubmed"),
                        containsString("tool=fitlog"),
                        containsString("term=creatine%20AND%20hasabstract"),
                        containsString("retstart=20"),
                        containsString("retmax=10"),
                        containsString("sort=pub_date"),
                        containsString("retmode=json"),
                        not(containsString("api_key")))))
                .andRespond(withSuccess("""
                        {"header":{"type":"esearch","version":"0.3"},
                         "esearchresult":{"count":"5321","retmax":"10","retstart":"20",
                           "idlist":["41234567","41234500"],"querytranslation":"creatine[All Fields]"}}""",
                        MediaType.APPLICATION_JSON));

        SearchResult r = c.search("creatine AND hasabstract", 20, 10, PaperSort.RECENT);

        server.verify();
        assertThat(r.count()).isEqualTo(5321);
        assertThat(r.pmids()).containsExactly("41234567", "41234500");
    }

    @Test
    void keyIsSentWhenConfigured() {
        PubMedClient c = client("abc123");
        server.expect(requestTo(containsString("api_key=abc123")))
                .andRespond(withSuccess("{\"esearchresult\":{\"count\":\"0\",\"idlist\":[]}}",
                        MediaType.APPLICATION_JSON));

        assertThat(c.search("x", 0, 10, PaperSort.RELEVANCE).pmids()).isEmpty();
        server.verify();
    }

    @Test
    void searchErrorIsUnavailable() {
        PubMedClient c = client(null);
        server.expect(requestTo(containsString("/esearch.fcgi")))
                .andRespond(withSuccess("{\"esearchresult\":{\"ERROR\":\"Invalid query\"}}",
                        MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> c.search("(", 0, 10, PaperSort.RECENT))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                    assertThat(e.getCode()).isEqualTo("PUBMED_UNAVAILABLE");
                });
    }

    @Test
    void rateLimitIsBusyAndServerErrorIsUnavailable() {
        PubMedClient c = client(null);
        server.expect(requestTo(containsString("/esearch.fcgi")))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        server.expect(requestTo(containsString("/esearch.fcgi")))
                .andRespond(withServerError());

        assertThatThrownBy(() -> c.search("x", 0, 10, PaperSort.RECENT))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(e.getCode()).isEqualTo("PUBMED_BUSY");
                });
        assertThatThrownBy(() -> c.search("x", 0, 10, PaperSort.RECENT))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getCode()).isEqualTo("PUBMED_UNAVAILABLE"));
    }

    @Test
    void summariesKeepRequestedOrderAndSkipMissing() {
        PubMedClient c = client(null);
        server.expect(requestTo(allOf(containsString("/esummary.fcgi?"),
                        containsString("id=222,111,333"))))
                .andRespond(withSuccess("""
                        {"header":{"type":"esummary"},
                         "result":{"uids":["111","222"],
                          "111":{"uid":"111","pubdate":"2025 Mar","sortpubdate":"2025/03/01 00:00",
                            "source":"Nutrients","title":"Protein intake and <i>muscle</i>   mass.",
                            "authors":[{"name":"Kim A","authtype":"Author"},{"name":"Lee B"},{"name":"Park C"},
                                       {"name":"Choi D"}],
                            "pubtype":["Journal Article","Meta-Analysis","Systematic Review"],
                            "articleids":[{"idtype":"pubmed","value":"111"},{"idtype":"doi","value":"10.3390/nu1"}],
                            "attributes":["Has Abstract"]},
                          "222":{"uid":"222","pubdate":"2024","source":"J Sports Sci","title":"Sprint study.",
                            "authors":[],"pubtype":["Randomized Controlled Trial"],"articleids":[],
                            "attributes":[]},
                          "333":{"uid":"333","error":"cannot get document summary"}}}""",
                        MediaType.APPLICATION_JSON));

        List<PaperSummary> list = c.summaries(List.of("222", "111", "333"));

        server.verify();
        assertThat(list).extracting(PaperSummary::pmid).containsExactly("222", "111");
        PaperSummary meta = list.get(1);
        assertThat(meta.title()).isEqualTo("Protein intake and muscle mass.");
        assertThat(meta.authors()).hasSize(4).startsWith("Kim A");
        assertThat(meta.journal()).isEqualTo("Nutrients");
        assertThat(meta.year()).isEqualTo(2025);
        assertThat(meta.doi()).isEqualTo("10.3390/nu1");
        assertThat(meta.hasAbstract()).isTrue();
        assertThat(PaperResponse.tags(meta.types())).containsExactly("META_ANALYSIS", "SYSTEMATIC_REVIEW");
        assertThat(list.get(0).year()).isEqualTo(2024);
        assertThat(list.get(0).hasAbstract()).isFalse();
        assertThat(PaperResponse.tags(list.get(0).types())).containsExactly("RCT");
    }

    @Test
    void emptySummaryRequestDoesNotCallPubMed() {
        PubMedClient c = client(null);
        assertThat(c.summaries(List.of())).isEmpty();
        server.verify();
    }

    @Test
    void abstractKeepsLabelsAndSkipsOtherLanguage() {
        PubMedClient c = client(null);
        server.expect(requestTo(allOf(containsString("/efetch.fcgi?"), containsString("id=111"),
                        containsString("retmode=xml"))))
                .andRespond(withSuccess("""
                        <?xml version="1.0" ?>
                        <!DOCTYPE PubmedArticleSet PUBLIC "-//NLM//DTD PubMedArticle, 1st January 2025//EN" "https://dtd.nlm.nih.gov/ncbi/pubmed/out/pubmed_250101.dtd">
                        <PubmedArticleSet><PubmedArticle><MedlineCitation><Article>
                          <Abstract>
                            <AbstractText Label="BACKGROUND" NlmCategory="BACKGROUND">Protein <i>matters</i>.</AbstractText>
                            <AbstractText Label="RESULTS">Lean mass rose by 1.2 kg.</AbstractText>
                          </Abstract>
                          </Article>
                          <OtherAbstract Language="spa"><AbstractText>Texto en español.</AbstractText></OtherAbstract>
                        </MedlineCitation></PubmedArticle></PubmedArticleSet>""",
                        MediaType.APPLICATION_XML));

        List<AbstractSection> a = c.abstractOf("111");

        server.verify();
        assertThat(a).containsExactly(new AbstractSection("BACKGROUND", "Protein matters."),
                new AbstractSection("RESULTS", "Lean mass rose by 1.2 kg."));
    }

    @Test
    void abstractDoesNotResolveExternalEntities() {
        PubMedClient c = client(null);
        server.expect(requestTo(containsString("/efetch.fcgi")))
                .andRespond(withSuccess("""
                        <?xml version="1.0"?>
                        <!DOCTYPE x [<!ENTITY secret SYSTEM "file:///etc/hostname">]>
                        <PubmedArticleSet><AbstractText>leak:&secret;</AbstractText></PubmedArticleSet>""",
                        MediaType.APPLICATION_XML));

        try {
            List<AbstractSection> a = c.abstractOf("1");
            assertThat(a).allSatisfy(s -> assertThat(s.text()).isEqualTo("leak:"));
        } catch (ApiException e) {
            assertThat(e.getCode()).isEqualTo("PUBMED_UNAVAILABLE");
        }
    }

    @Test
    void koreanWordsAreTranslatedLongestFirst() {
        assertThat(PaperQuery.translate("간헐적 단식 근력운동")).isEqualTo("intermittent fasting resistance training");
        assertThat(PaperQuery.translate("creatine")).isEqualTo("creatine");
        assertThat(PaperQuery.translate("x".repeat(150))).hasSize(PaperQuery.MAX_QUERY);
        assertThat(PaperQuery.term(PaperCategory.NUTRITION, "protein", PaperEvidence.TRIALS, true))
                .startsWith(PaperCategory.NUTRITION.term())
                .endsWith(" AND (protein) AND randomized controlled trial[pt] AND hasabstract"
                        + " AND free full text[sb]");
    }
}
