package com.fitlog.paper;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fitlog.TestUsers;
import com.fitlog.TestcontainersConfiguration;
import com.fitlog.auth.AuthUser;
import com.fitlog.common.ApiException;
import com.fitlog.paper.PubMedClient.AbstractSection;
import com.fitlog.paper.PubMedClient.SearchResult;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

/** 논문 탭 API + 실제 PostgreSQL(V13). PubMed는 PubMedClient를 대체한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PaperIntegrationTest {

    @Autowired
    WebApplicationContext ctx;

    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @MockitoBean
    PubMedClient client;

    AuthUser me;

    @BeforeEach
    void clean() {
        jdbc.execute("TRUNCATE paper_scrap, app_user RESTART IDENTITY CASCADE");
        me = TestUsers.create(jdbc, "tester");
        mvc = TestUsers.mvcAs(ctx, me);
    }

    private static PaperSummary paper(String pmid, String title) {
        return new PaperSummary(pmid, title, List.of("Kim A", "Lee B", "Park C", "Choi D"), "Nutrients",
                "2025 Mar", 2025, "10.3390/nu" + pmid, List.of("Journal Article", "Meta-Analysis"), true);
    }

    @Test
    void searchTranslatesKoreanAndMarksScrapped() throws Exception {
        when(client.search(argThat(t -> t.startsWith(PaperCategory.NUTRITION.term())
                && t.contains("AND (creatine muscle)")), eq(10), eq(10), eq(PaperSort.RECENT)))
                .thenReturn(new SearchResult(12_345, List.of("901", "902")));
        when(client.summaries(List.of("901", "902")))
                .thenReturn(List.of(paper("901", "Creatine A"), paper("902", "Creatine B")));
        jdbc.update("INSERT INTO paper_scrap (user_id, pmid, title) VALUES (?, '902', 'Creatine B')", me.id());

        mvc.perform(get("/api/v1/papers").param("category", "NUTRITION").param("q", "크레아틴 근육")
                        .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].pmid").value("901"))
                .andExpect(jsonPath("$.items[0].authors", hasSize(3)))
                .andExpect(jsonPath("$.items[0].authorCount").value(4))
                .andExpect(jsonPath("$.items[0].tags[0]").value("META_ANALYSIS"))
                .andExpect(jsonPath("$.items[0].url").value("https://pubmed.ncbi.nlm.nih.gov/901/"))
                .andExpect(jsonPath("$.items[0].scrapped").value(false))
                .andExpect(jsonPath("$.items[1].scrapped").value(true))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.totalElements").value(12_345))
                .andExpect(jsonPath("$.totalPages").value(1000))
                .andExpect(jsonPath("$.searchedAs").value("creatine muscle"));
    }

    @Test
    void searchResultsAreCached() throws Exception {
        when(client.search(any(), anyInt(), anyInt(), any())).thenReturn(new SearchResult(1, List.of("777")));
        when(client.summaries(List.of("777"))).thenReturn(List.of(paper("777", "Cached")));

        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/api/v1/papers").param("category", "MEDICINE").param("q", "cache-test-unique"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items[0].title").value("Cached"))
                    .andExpect(jsonPath("$.searchedAs").value(nullValue()));
        }
        verify(client, times(1)).search(any(), anyInt(), anyInt(), any());
    }

    @Test
    void invalidRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/v1/papers").param("q", "x".repeat(101))).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/papers").param("page", "1000")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/papers").param("category", "ASTROLOGY")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/papers/abc/abstract")).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/papers/scraps/12a")).andExpect(status().isBadRequest());
        verify(client, never()).search(any(), anyInt(), anyInt(), any());
    }

    @Test
    void abstractSections() throws Exception {
        when(client.abstractOf("555")).thenReturn(List.of(new AbstractSection("RESULTS", "It worked.")));

        mvc.perform(get("/api/v1/papers/555/abstract"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pmid").value("555"))
                .andExpect(jsonPath("$.sections[0].label").value("RESULTS"))
                .andExpect(jsonPath("$.sections[0].text").value("It worked."));
    }

    @Test
    void scrapListAndUnscrapPerUser() throws Exception {
        when(client.summaries(List.of("911"))).thenReturn(List.of(paper("911", "Creatine A")));
        when(client.summaries(List.of("912"))).thenReturn(List.of(paper("912", "Creatine B")));

        mvc.perform(put("/api/v1/papers/scraps/911").param("category", "NUTRITION"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scrapped").value(true))
                .andExpect(jsonPath("$.category").value("NUTRITION"))
                .andExpect(jsonPath("$.scrappedAt").isNotEmpty());
        mvc.perform(put("/api/v1/papers/scraps/912")).andExpect(status().isOk());
        // 두 번 해도 그대로(PubMed를 다시 부르지 않음)
        mvc.perform(put("/api/v1/papers/scraps/911")).andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("NUTRITION"));
        verify(client, times(1)).summaries(List.of("911"));

        mvc.perform(get("/api/v1/papers/scraps"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].pmid").value("912"))
                .andExpect(jsonPath("$[1].pmid").value("911"))
                .andExpect(jsonPath("$[1].title").value("Creatine A"))
                .andExpect(jsonPath("$[1].authors", hasSize(3)))
                .andExpect(jsonPath("$[1].authorCount").value(4))
                .andExpect(jsonPath("$[1].doi").value("10.3390/nu911"))
                .andExpect(jsonPath("$[1].tags[0]").value("META_ANALYSIS"))
                .andExpect(jsonPath("$[1].scrapped").value(true));

        // 다른 사용자에게는 보이지 않고 지울 수도 없음
        MockMvc other = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "other"));
        other.perform(get("/api/v1/papers/scraps")).andExpect(jsonPath("$", hasSize(0)));
        other.perform(delete("/api/v1/papers/scraps/911")).andExpect(status().isNotFound());

        mvc.perform(delete("/api/v1/papers/scraps/911")).andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/papers/scraps/911")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/papers/scraps")).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void scrapOfUnknownPaperIsNotFoundAndPubMedErrorsAreClean() throws Exception {
        when(client.summaries(List.of("404"))).thenReturn(List.of());
        mvc.perform(put("/api/v1/papers/scraps/404")).andExpect(status().isNotFound());

        when(client.search(any(), anyInt(), anyInt(), any())).thenThrow(PubMedClient.unavailable());
        mvc.perform(get("/api/v1/papers").param("q", "error-case"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("PUBMED_UNAVAILABLE"));

        when(client.abstractOf("1")).thenThrow(new ApiException(HttpStatus.TOO_MANY_REQUESTS, "PUBMED_BUSY", "busy"));
        mvc.perform(get("/api/v1/papers/1/abstract"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("PUBMED_BUSY"));
    }
}
