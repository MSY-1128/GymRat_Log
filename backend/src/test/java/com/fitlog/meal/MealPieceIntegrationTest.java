package com.fitlog.meal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.closeTo;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fitlog.TestUsers;
import com.fitlog.TestcontainersConfiguration;
import com.fitlog.food.PieceWeights;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.context.WebApplicationContext;

/** 개수(EA)·인분 단위 입력. g 변환은 서버가 한다. 실제 PostgreSQL. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class MealPieceIntegrationTest {

    private static final String DAY = "2026-12-09";

    @Autowired
    WebApplicationContext ctx;

    @Autowired
    JdbcTemplate jdbc;

    MockMvc mvc;
    MockMvc other;

    @BeforeEach
    void setUp() {
        jdbc.execute("TRUNCATE meal_entry, exercise_entry, food, exercise, profile, seed_history, app_user "
                + "RESTART IDENTITY CASCADE");
        mvc = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "tester"));
        other = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "other"));
    }

    private ResultActions send(MockMvc as, MockHttpServletRequestBuilder req, String body) throws Exception {
        return as.perform(req.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long food(String json) throws Exception {
        String body = send(mvc, post("/api/v1/foods"), json).andExpect(status().isCreated()).andReturn()
                .getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    @Test
    void defaultPieceWeightsByName() {
        assertThat(PieceWeights.defaultFor("김밥").orElseThrow().grams()).isEqualByComparingTo("23");
        assertThat(PieceWeights.defaultFor("김밥").orElseThrow().label()).isEqualTo("알");
        // 유부초밥은 초밥보다 먼저
        assertThat(PieceWeights.defaultFor("유부초밥").orElseThrow().grams()).isEqualByComparingTo("30");
        assertThat(PieceWeights.defaultFor("연어 초밥").orElseThrow().grams()).isEqualByComparingTo("25");
        assertThat(PieceWeights.defaultFor("삶은 달걀").orElseThrow().grams()).isEqualByComparingTo("50");
        // 계란국·만둣국은 낱개가 아니다
        assertThat(PieceWeights.defaultFor("계란국")).isEmpty();
        assertThat(PieceWeights.defaultFor("만둣국")).isEmpty();
        assertThat(PieceWeights.defaultFor("현미밥")).isEmpty();
    }

    @Test
    void piecesAreConvertedToGramsOnTheServerAndKeptForEditing() throws Exception {
        long kimbap = food("""
                {"name":"김밥","kcal":150,"carbsG":25,"proteinG":5,"fatG":3}
                """);
        // 음식 응답에 1개 무게 기본값
        mvc.perform(get("/api/v1/foods").param("q", "김밥"))
                .andExpect(jsonPath("$.items[0].pieceGrams").value(23))
                .andExpect(jsonPath("$.items[0].pieceLabel").value("알"))
                .andExpect(jsonPath("$.items[0].pieceCustom").value(false));

        // 6알 → 138g. 클라이언트가 보낸 grams(999)는 쓰지 않는다
        String body = send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"PIECE","quantity":6,"grams":999}
                """.formatted(DAY, kimbap))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.grams").value(138.0))
                .andExpect(jsonPath("$.unit").value("PIECE"))
                .andExpect(jsonPath("$.quantity").value(6))
                .andExpect(jsonPath("$.unitGrams").value(23))
                .andExpect(jsonPath("$.unitLabel").value("알"))
                .andExpect(jsonPath("$.calculatedKcal").value(closeTo(207.0, 0.001)))
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mvc.perform(get("/api/v1/summary").param("date", DAY))
                .andExpect(jsonPath("$.consumedKcal").value(closeTo(207.0, 0.001)));

        // 그램으로 고치면 단위도 G로
        send(mvc, put("/api/v1/meals/" + id), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"grams":100}
                """.formatted(DAY, kimbap))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unit").value("G"))
                .andExpect(jsonPath("$.quantity").value(nullValue()));

        // 다른 날로 복사해도 단위가 따라간다
        send(mvc, put("/api/v1/meals/" + id), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"PIECE","quantity":4}
                """.formatted(DAY, kimbap)).andExpect(jsonPath("$.grams").value(92.0));
        send(mvc, post("/api/v1/meals/copy"), """
                {"ids":[%d],"date":"2026-12-10"}
                """.formatted(id))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0].unit").value("PIECE"))
                .andExpect(jsonPath("$[0].quantity").value(4));
    }

    @Test
    void customPieceWeightIsPerUserAndCanBeReset() throws Exception {
        long kimbap = food("""
                {"name":"김밥","kcal":150,"carbsG":25,"proteinG":5,"fatG":3}
                """);
        // 샘플·식약처처럼 여러 사람이 보는 음식으로 만든다
        jdbc.update("UPDATE food SET source = 'DEMO', owner_id = NULL WHERE id = ?", kimbap);

        send(mvc, put("/api/v1/foods/" + kimbap + "/piece"), "{\"grams\":30}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pieceGrams").value(30))
                .andExpect(jsonPath("$.pieceCustom").value(true));
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"PIECE","quantity":2}
                """.formatted(DAY, kimbap)).andExpect(jsonPath("$.grams").value(60.0));

        // 다른 사용자에게는 기본값 그대로
        other.perform(get("/api/v1/foods").param("q", "김밥"))
                .andExpect(jsonPath("$.items[0].pieceGrams").value(23))
                .andExpect(jsonPath("$.items[0].pieceCustom").value(false));
        // 최근 음식에도 내 값
        mvc.perform(get("/api/v1/foods/recent")).andExpect(jsonPath("$[0].food.pieceGrams").value(30));

        mvc.perform(delete("/api/v1/foods/" + kimbap + "/piece"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pieceGrams").value(23))
                .andExpect(jsonPath("$.pieceCustom").value(false));
        send(mvc, put("/api/v1/foods/" + kimbap + "/piece"), "{\"grams\":0}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.grams").exists());
    }

    @Test
    void piecesNeedAWeightAndServingsNeedAServingSize() throws Exception {
        long rice = food("""
                {"name":"현미밥","kcal":150,"carbsG":32,"proteinG":3,"fatG":1}
                """);
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"PIECE","quantity":2}
                """.formatted(DAY, rice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.unit").value("이 음식의 1개 무게를 먼저 정해 주세요."));
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"SERVING","quantity":1}
                """.formatted(DAY, rice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.unit").exists());
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d,"unit":"PIECE"}
                """.formatted(DAY, rice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.quantity").exists());
        // 그램도 단위도 없으면
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"LUNCH","foodId":%d}
                """.formatted(DAY, rice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.grams").exists());

        long bun = food("""
                {"name":"찐빵","kcal":250,"carbsG":45,"proteinG":6,"fatG":4,"servingGrams":80}
                """);
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"SNACK","foodId":%d,"unit":"SERVING","quantity":1.5}
                """.formatted(DAY, bun))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.grams").value(120.0))
                .andExpect(jsonPath("$.unit").value("SERVING"));
        // 합계 5,000g 초과
        send(mvc, post("/api/v1/meals"), """
                {"date":"%s","mealType":"SNACK","foodId":%d,"unit":"SERVING","quantity":100}
                """.formatted(DAY, bun))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.quantity").exists());
    }
}
