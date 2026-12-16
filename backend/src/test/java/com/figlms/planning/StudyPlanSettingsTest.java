package com.figlms.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/**
 * REQ-PLN-12..15: plan settings, skipped terms, pinned courses and why each course is where it is. student3 has
 * completed nothing; the clock is 27 Nov 2026, so the plan starts in 2027-SPRING.
 */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class StudyPlanSettingsTest {

    static final String PASSWORD = StudyPlannerTest.PASSWORD;

    @Autowired
    MockMvc mvc;

    @Autowired
    TestClock clock;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void resetClock() {
        clock.reset();
    }

    JsonNode plan(String student) throws Exception {
        return json.readTree(mvc.perform(get("/api/planning/students/" + student + "/plan").with(httpBasic(student, PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    ResultActions settings(String caller, String student, String body) throws Exception {
        return mvc.perform(put("/api/planning/students/" + student + "/preferences").with(httpBasic(caller, PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    ResultActions pin(String caller, String student, String code, String term) throws Exception {
        return mvc.perform(put("/api/planning/students/" + student + "/pins/" + code).with(httpBasic(caller, PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content("{\"term\":\"" + term + "\"}"));
    }

    static JsonNode course(JsonNode plan, String code) {
        for (JsonNode term : plan.get("terms")) {
            for (JsonNode c : term.get("courses")) {
                if (c.get("code").asText().equals(code)) {
                    return c;
                }
            }
        }
        return null;
    }

    static String termOf(JsonNode plan, String code) {
        for (JsonNode term : plan.get("terms")) {
            for (JsonNode c : term.get("courses")) {
                if (c.get("code").asText().equals(code)) {
                    return term.get("term").asText();
                }
            }
        }
        return null;
    }

    @Test
    void normal_settingsAreStoredAndTheTermCountIsUsedWithoutAQuery() throws Exception {
        settings("student3", "student3", "{\"terms\":6,\"goal\":\"BALANCED\",\"spreadHardCourses\":false}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.terms").value(6))
                .andExpect(jsonPath("$.goal").value("BALANCED")).andExpect(jsonPath("$.spreadHardCourses").value(false));
        mvc.perform(get("/api/planning/students/student3/preferences").with(httpBasic("student3", PASSWORD)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.terms").value(6))
                .andExpect(jsonPath("$.maxCreditsPerTerm").doesNotExist());
        JsonNode plan = plan("student3");
        assertThat(plan.get("terms")).hasSize(6);
        assertThat(plan.get("settings").get("goal").asText()).isEqualTo("BALANCED");
    }

    @Test
    void normal_balancedGoalUsesEveryTerm() throws Exception {
        settings("student3", "student3", "{\"terms\":6}").andExpect(status().isOk());
        JsonNode early = plan("student3");
        settings("student3", "student3", "{\"terms\":6,\"goal\":\"BALANCED\"}").andExpect(status().isOk());
        JsonNode balanced = plan("student3");
        StudyPlannerTest.assertValid(balanced, 30, Set.of());
        balanced.get("terms").forEach(t -> assertThat(t.get("courses")).isNotEmpty());
        assertThat(spread(balanced)).isLessThan(spread(early));
    }

    /** Most minus fewest credits of a term. */
    static int spread(JsonNode plan) {
        List<Integer> credits = new ArrayList<>();
        plan.get("terms").forEach(t -> credits.add(t.get("credits").asInt()));
        return credits.stream().max(Integer::compare).orElseThrow() - credits.stream().min(Integer::compare).orElseThrow();
    }

    @Test
    void normal_aSkippedTermStaysEmptyAndTheOthersStillCount() throws Exception {
        // Without the autumn 2027 term the chain CS101 -> CS201 -> CS202 -> CS301 needs five usable terms.
        settings("student3", "student3", "{\"terms\":5,\"skippedTerms\":[\"2027-FALL\"]}").andExpect(status().isOk())
                .andExpect(jsonPath("$.skippedTerms[0]").value("2027-FALL"));
        JsonNode plan = plan("student3");
        assertThat(plan.get("terms")).hasSize(6);
        JsonNode fall = plan.get("terms").get(1);
        assertThat(fall.get("term").asText()).isEqualTo("2027-FALL");
        assertThat(fall.get("skipped").asBoolean()).isTrue();
        assertThat(fall.get("courses")).isEmpty();
        assertThat(plan.get("valid").asBoolean()).isTrue();
        assertThat(plan.get("unplanned")).isEmpty();
    }

    @Test
    void normal_aPinnedCourseStaysWhereTheStudentPutIt() throws Exception {
        pin("student3", "student3", "CS210", "2028-SPRING").andExpect(status().isOk())
                .andExpect(jsonPath("$.CS210").value("2028-SPRING"));
        JsonNode plan = plan("student3");
        assertThat(termOf(plan, "CS210")).isEqualTo("2028-SPRING");
        assertThat(course(plan, "CS210").get("pinned").asBoolean()).isTrue();
        assertThat(course(plan, "CS210").get("why").get("reason").asText()).isEqualTo("PINNED");
        assertThat(plan.get("valid").asBoolean()).isTrue();
        assertThat(plan.get("pinConflicts")).isEmpty();
        // CS310 needs CS210, so it moves after it.
        assertThat(termOf(plan, "CS310")).isEqualTo("2028-FALL");

        mvc.perform(delete("/api/planning/students/student3/pins/CS210").with(httpBasic("student3", PASSWORD)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.CS210").doesNotExist());
        assertThat(course(plan("student3"), "CS210").get("pinned").asBoolean()).isFalse();
    }

    @Test
    void boundary_aPinThatBreaksAPrerequisiteIsReported() throws Exception {
        // MATH201 needs MATH101, which cannot come before the first term.
        pin("student3", "student3", "MATH201", "2027-SPRING").andExpect(status().isOk());
        JsonNode plan = plan("student3");
        assertThat(plan.get("valid").asBoolean()).isFalse();
        JsonNode conflict = plan.get("pinConflicts").get(0);
        assertThat(conflict.get("code").asText()).isEqualTo("MATH201");
        assertThat(conflict.get("problems").toString()).contains("PREREQUISITE_NOT_BEFORE");
    }

    @Test
    void boundary_aPinOutsideThePlanIsIgnoredAndReported() throws Exception {
        pin("student3", "student3", "CS101", "2030-FALL").andExpect(status().isOk());
        JsonNode plan = plan("student3");
        assertThat(plan.get("valid").asBoolean()).isTrue();
        assertThat(termOf(plan, "CS101")).isEqualTo("2027-SPRING");
        assertThat(plan.get("pinConflicts").get(0).get("problems").get(0).asText()).isEqualTo("OUTSIDE_PLAN");
    }

    @Test
    void normal_whyEachCourseIsInItsTerm() throws Exception {
        JsonNode plan = plan("student3");
        assertThat(course(plan, "CS101").get("why").get("reason").asText()).isEqualTo("EARLIEST");
        JsonNode cs201 = course(plan, "CS201").get("why");
        assertThat(cs201.get("reason").asText()).isEqualTo("EARLIEST");
        assertThat(cs201.get("after").get(0).asText()).isEqualTo("CS101");
        plan.get("terms").forEach(t -> t.get("courses").forEach(c -> assertThat(c.get("why").get("reason").asText())
                .isIn("EARLIEST", "LATER")));
    }

    @Test
    void invalid_badSettingsAndPins() throws Exception {
        settings("student3", "student3", "{\"terms\":9}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_TERMS"));
        settings("student3", "student3", "{\"goal\":\"FAST\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_GOAL"));
        settings("student3", "student3", "{\"skippedTerms\":[\"2026-FALL\"]}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_SKIPPED_TERM"));
        settings("student3", "student3", "{\"skippedTerms\":[\"autumn\"]}").andExpect(status().isBadRequest());
        // CS202 is taught only in spring.
        pin("student3", "student3", "CS202", "2027-FALL").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("PIN_NOT_OFFERED"));
        pin("student3", "student3", "NOPE", "2027-FALL").andExpect(status().isNotFound());
        // student1 passed CS101.
        pin("student1", "student1", "CS101", "2027-SPRING").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("PIN_COMPLETED"));
    }

    @Test
    void unauthorized_onlyTheStudentAndTheAdminChangeThePlan() throws Exception {
        pin("teacher1", "student3", "CS101", "2027-SPRING").andExpect(status().isForbidden());
        settings("student4", "student3", "{\"terms\":5}").andExpect(status().isForbidden());
        pin("admin", "student3", "CS101", "2027-SPRING").andExpect(status().isOk());
    }

    @Test
    void normal_advisorsAndTheAdminChooseAStudentStudentsPlanTheirOwn() throws Exception {
        mvc.perform(get("/api/planning/students").with(httpBasic("student3", PASSWORD))).andExpect(status().isOk())
                .andExpect(jsonPath("$.staff").value(false)).andExpect(jsonPath("$.students.length()").value(0));
        mvc.perform(get("/api/planning/students").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(jsonPath("$.staff").value(true)).andExpect(jsonPath("$.mayChange").value(false))
                .andExpect(jsonPath("$.students.length()").value(5))
                .andExpect(jsonPath("$.students[0].username").value("student1"));
        mvc.perform(get("/api/planning/students").with(httpBasic("teacher2", PASSWORD)))
                .andExpect(jsonPath("$.staff").value(false));
        mvc.perform(get("/api/planning/students").with(httpBasic("admin", PASSWORD)))
                .andExpect(jsonPath("$.staff").value(true)).andExpect(jsonPath("$.mayChange").value(true))
                .andExpect(jsonPath("$.students.length()").value(5));
    }
}
