package com.fitlog.meal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fitlog.TestUsers;
import com.fitlog.TestcontainersConfiguration;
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

/** 다이어리 기능: 탄·지 목표, 즐겨찾기, 최근 음식, 기록 복사. 실제 PostgreSQL. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DiaryIntegrationTest {

    private static final String PROFILE = """
            {"age":30,"sexForFormula":"MALE","heightCm":175,"weightKg":70,"activityFactor":1.2,"goal":"MAINTAIN"%s}
            """;

    @Autowired
    WebApplicationContext ctx;

    @Autowired
    JdbcTemplate jdbc;

    MockMvc mvc;

    @BeforeEach
    void setUp() {
        jdbc.execute("TRUNCATE meal_entry, exercise_entry, food, exercise, profile, seed_history, app_user "
                + "RESTART IDENTITY CASCADE");
        mvc = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "tester"));
    }

    private ResultActions send(MockHttpServletRequestBuilder req, String body) throws Exception {
        return mvc.perform(req.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long food(String name, int kcal) throws Exception {
        String body = send(post("/api/v1/foods"), """
                {"name":"%s","kcal":%d,"carbsG":10,"proteinG":10,"fatG":5}
                """.formatted(name, kcal)).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    private long meal(String date, String type, long foodId, int grams) throws Exception {
        String body = send(post("/api/v1/meals"), """
                {"date":"%s","mealType":"%s","foodId":%d,"grams":%d}
                """.formatted(date, type, foodId, grams)).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    @Test
    void macroTargetsSplitTheCalorieTargetOrUseFixedGrams() throws Exception {
        // 목표 열량이 없으면 단백질(체중 × 1.6)만, 탄·지는 null
        send(put("/api/v1/profile"), PROFILE.formatted(""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.macroMode").value("RATIO"))
                .andExpect(jsonPath("$.fatPct").value(25))
                .andExpect(jsonPath("$.macroTargets.proteinG").value(112))
                .andExpect(jsonPath("$.macroTargets.proteinBasis").value("BODY_WEIGHT"))
                .andExpect(jsonPath("$.macroTargets.carbsG").value(nullValue()));

        // 2000kcal, 지방 30%: 지방 67g(600kcal), 탄수화물 (2000 − 448 − 603) ÷ 4 = 237g
        send(put("/api/v1/profile"), PROFILE.formatted(",\"dailyTargetKcal\":2000,\"fatPct\":30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.macroTargets.kcal").value(2000))
                .andExpect(jsonPath("$.macroTargets.fatG").value(67))
                .andExpect(jsonPath("$.macroTargets.carbsG").value(237));

        // 고정 g은 두 값이 모두 필요하다
        send(put("/api/v1/profile"), PROFILE.formatted(",\"macroMode\":\"FIXED\",\"carbsTargetG\":250"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.fatTargetG").exists());
        send(put("/api/v1/profile"), PROFILE.formatted(",\"macroMode\":\"FIXED\",\"carbsTargetG\":250,\"fatTargetG\":60"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.carbsTargetG").value(250))
                .andExpect(jsonPath("$.macroTargets.carbsG").value(250))
                .andExpect(jsonPath("$.macroTargets.fatG").value(60));

        // 범위 밖
        send(put("/api/v1/profile"), PROFILE.formatted(",\"fatPct\":50"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.fatPct").exists());
    }

    @Test
    void favoritesAreSearchableSortableAndPerUser() throws Exception {
        long apple = food("사과", 52);
        long banana = food("바나나", 89);
        food("귤", 40);

        mvc.perform(put("/api/v1/foods/" + banana + "/favorite"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favorite").value(true));
        mvc.perform(get("/api/v1/foods").param("favorites", "true"))
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].name").value("바나나"))
                .andExpect(jsonPath("$.items[0].favorite").value(true));
        // 전체 목록에도 표시, 가나다 역순
        mvc.perform(get("/api/v1/foods").param("sort", "NAME_DESC"))
                .andExpect(jsonPath("$.items[0].name").value("사과"))
                .andExpect(jsonPath("$.items[2].name").value("귤"));
        mvc.perform(get("/api/v1/foods").param("q", "바나"))
                .andExpect(jsonPath("$.items[0].favorite").value(true));

        mvc.perform(delete("/api/v1/foods/" + banana + "/favorite"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favorite").value(false));
        mvc.perform(get("/api/v1/foods").param("favorites", "true")).andExpect(jsonPath("$.items", hasSize(0)));

        // 남의 음식은 즐겨찾기할 수 없다(404)
        MockMvc other = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "other"));
        other.perform(put("/api/v1/foods/" + apple + "/favorite")).andExpect(status().isNotFound());
    }

    @Test
    void recentFoodsKeepTheLastAmountAndSortByFrequency() throws Exception {
        long rice = food("현미밥", 150);
        long egg = food("달걀", 140);
        meal("2026-11-20", "BREAKFAST", egg, 50);
        meal("2026-11-21", "BREAKFAST", egg, 100);
        meal("2026-11-22", "LUNCH", rice, 210);

        // 최근 순: 마지막 기록의 양·끼니·날짜, 횟수
        mvc.perform(get("/api/v1/foods/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].food.name").value("현미밥"))
                .andExpect(jsonPath("$[0].lastGrams").value(210.0))
                .andExpect(jsonPath("$[0].lastMealType").value("LUNCH"))
                .andExpect(jsonPath("$[1].food.name").value("달걀"))
                .andExpect(jsonPath("$[1].lastGrams").value(100.0))
                .andExpect(jsonPath("$[1].lastEatenOn").value("2026-11-21"))
                .andExpect(jsonPath("$[1].timesEaten").value(2));
        // 자주 먹은 순
        mvc.perform(get("/api/v1/foods/recent").param("sort", "FREQUENT").param("limit", "1"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].food.name").value("달걀"));

        // 내 목록에서 지운 음식은 빠진다
        mvc.perform(delete("/api/v1/foods/" + rice)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/foods/recent")).andExpect(jsonPath("$", hasSize(1)));

        mvc.perform(get("/api/v1/foods/recent").param("limit", "0")).andExpect(status().isBadRequest());
    }

    @Test
    void copiesSelectedRecordsToAnotherDayKeepingSnapshots() throws Exception {
        long rice = food("현미밥", 150);
        long a = meal("2026-11-20", "BREAKFAST", rice, 200);
        long b = meal("2026-11-20", "LUNCH", rice, 100);

        // 원래 끼니 그대로
        send(post("/api/v1/meals/copy"), """
                {"ids":[%d,%d],"date":"2026-11-21"}
                """.formatted(a, b))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].date").value("2026-11-21"))
                .andExpect(jsonPath("$[0].mealType").value("BREAKFAST"))
                .andExpect(jsonPath("$[0].calculatedKcal").value(300.0))
                .andExpect(jsonPath("$[1].mealType").value("LUNCH"));
        // 끼니를 바꿔서
        send(post("/api/v1/meals/copy"), """
                {"ids":[%d],"date":"2026-11-22","mealType":"SNACK"}
                """.formatted(a))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0].mealType").value("SNACK"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM meal_entry", Integer.class)).isEqualTo(5);

        // 남의 기록·없는 기록·빈 목록
        MockMvc other = TestUsers.mvcAs(ctx, TestUsers.create(jdbc, "other"));
        other.perform(post("/api/v1/meals/copy").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[%d],\"date\":\"2026-11-21\"}".formatted(a)))
                .andExpect(status().isNotFound());
        send(post("/api/v1/meals/copy"), "{\"ids\":[],\"date\":\"2026-11-21\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.ids").exists());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM meal_entry", Integer.class)).isEqualTo(5);
    }
}
