package com.figlms.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * REQ-PLN-01..10 through {@code /api/planning}, on the sample curriculum of V10 (10 courses, 54 credits) and the
 * clock at 27 Nov 2026, so the first planned term is spring 2027.
 */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class StudyPlannerTest {

    static final String PASSWORD = "test-password";

    /** Prerequisites of the sample curriculum (V10). */
    static final Map<String, Set<String>> PREREQUISITES = Map.of(
            "CS201", Set.of("CS101"), "MATH201", Set.of("MATH101"), "CS210", Set.of("CS101"),
            "CS220", Set.of("CS101"), "CS202", Set.of("CS201", "MATH101"), "CS310", Set.of("CS201", "CS210"),
            "CS320", Set.of("CS220"), "CS301", Set.of("CS202", "CS220"));

    static final Set<String> FALL_ONLY = Set.of("CS220", "CS310", "CS301");
    static final Set<String> SPRING_ONLY = Set.of("CS210", "CS202", "CS320");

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

    JsonNode plan(String caller, String student, String query) throws Exception {
        String body = mvc.perform(get("/api/planning/students/" + student + "/plan" + query).with(httpBasic(caller, PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    /** code -> index of its term. */
    static Map<String, Integer> termOf(JsonNode plan) {
        Map<String, Integer> result = new HashMap<>();
        JsonNode terms = plan.get("terms");
        for (int i = 0; i < terms.size(); i++) {
            for (JsonNode c : terms.get(i).get("courses")) {
                result.put(c.get("code").asText(), i);
            }
        }
        return result;
    }

    /** Checks every hard rule on the returned plan itself, not on the solver's score. */
    static void assertValid(JsonNode plan, int creditLimit, Set<String> completed) {
        assertThat(plan.get("valid").asBoolean()).isTrue();
        Map<String, Integer> term = termOf(plan);
        JsonNode terms = plan.get("terms");
        for (int i = 0; i < terms.size(); i++) {
            JsonNode t = terms.get(i);
            int sum = 0;
            for (JsonNode c : t.get("courses")) {
                sum += c.get("credits").asInt();
                String code = c.get("code").asText();
                boolean spring = t.get("term").asText().endsWith("SPRING");
                if (spring) {
                    assertThat(FALL_ONLY).as(code + " in " + t.get("term")).doesNotContain(code);
                } else {
                    assertThat(SPRING_ONLY).as(code + " in " + t.get("term")).doesNotContain(code);
                }
                for (String p : PREREQUISITES.getOrDefault(code, Set.of())) {
                    if (!completed.contains(p)) {
                        assertThat(term).as(code + " needs " + p).containsKey(p);
                        assertThat(term.get(p)).as(p + " before " + code).isLessThan(i);
                    }
                }
            }
            assertThat(sum).isEqualTo(t.get("credits").asInt()).isLessThanOrEqualTo(creditLimit);
        }
        for (String c : completed) {
            assertThat(term).doesNotContainKey(c);
        }
    }

    @Test
    void normal_student3GetsAValidFourTermPlanStartingWithCs101() throws Exception {
        JsonNode plan = plan("student3", "student3", "");
        assertThat(plan.get("firstTerm").asText()).isEqualTo("2027-SPRING");
        assertThat(plan.get("terms")).hasSize(4);
        assertThat(plan.get("completed")).isEmpty();
        assertValid(plan, 30, Set.of());
        Map<String, Integer> term = termOf(plan);
        assertThat(term).hasSize(10);
        assertThat(plan.get("unplanned")).isEmpty();
        // student3 failed CS101 (40 < 50): it comes first, CS201 the term after.
        assertThat(term.get("CS101")).isZero();
        assertThat(term.get("CS201")).isEqualTo(1);
        assertThat(plan.get("score").asText()).startsWith("0hard/0medium/");
    }

    @Test
    void normal_completedCoursesAreLeftOut() throws Exception {
        // student1 completed CS101 (85).
        JsonNode plan = plan("student1", "student1", "");
        assertThat(plan.get("completed")).extracting(JsonNode::asText).containsExactly("CS101");
        assertValid(plan, 30, Set.of("CS101"));
        assertThat(termOf(plan)).hasSize(9).containsEntry("CS201", 0);
    }

    @Test
    void normal_samePlanForTheSameInput() throws Exception {
        assertThat(plan("student3", "student3", "")).isEqualTo(plan("student3", "student3", ""));
    }

    @Test
    void normal_hardCoursesAreSpreadOverTerms() throws Exception {
        // The sample's hard courses are taught in different seasons; the constraint itself is checked with two hard
        // courses that could share a term in StudyPlanConstraintsTest.
        JsonNode plan = plan("student3", "student3", "?terms=6");
        assertValid(plan, 30, Set.of());
        for (JsonNode t : plan.get("terms")) {
            long hard = 0;
            for (JsonNode c : t.get("courses")) {
                if (c.get("difficulty").asInt() == 3) {
                    hard++;
                }
            }
            assertThat(hard).isLessThanOrEqualTo(1);
        }
        assertThat(plan.get("warnings")).isEmpty();
    }

    @Test
    void normal_coursesWithoutPrerequisitesComeFirst() throws Exception {
        // With 8 terms nothing forces MATH101 early; only REQ-PLN-08 puts it in the first term.
        Map<String, Integer> term = termOf(plan("student3", "student3", "?terms=8"));
        assertThat(term).hasSize(10).containsEntry("MATH101", 0).containsEntry("CS101", 0);
    }

    @Test
    void boundary_tooFewTermsLeavesTheLongChainOutWithAReason() throws Exception {
        // CS101 -> CS201 -> CS202 -> CS301 needs four terms; with two, CS202 and CS301 cannot fit.
        JsonNode plan = plan("student3", "student3", "?terms=2");
        assertValid(plan, 30, Set.of());
        Map<String, String> reasons = new HashMap<>();
        plan.get("unplanned").forEach(u -> reasons.put(u.get("code").asText(), u.get("reason").asText()));
        assertThat(reasons).containsEntry("CS202", "NO_TERM_LEFT").containsEntry("CS301", "PREREQUISITE_NOT_PLANNED");
        assertThat(plan.get("score").asText()).startsWith("0hard/-");
    }

    @Test
    void normal_preferenceKeepsTermsLight() throws Exception {
        // Without a preference the 6-term plan has a term with more than 11 credits (finish early packs the first
        // terms); with 11 every term stays at or below it and all 10 courses are still planned.
        assertThat(maxTermCredits(plan("student3", "student3", "?terms=6"))).isGreaterThan(11);
        mvc.perform(put("/api/planning/students/student3/preferences").with(httpBasic("student3", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"maxCreditsPerTerm\":11}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maxCreditsPerTerm").value(11));
        JsonNode plan = plan("student3", "student3", "?terms=6");
        assertThat(plan.get("preferredMaxCredits").asInt()).isEqualTo(11);
        assertValid(plan, 30, Set.of());
        assertThat(termOf(plan)).hasSize(10);
        assertThat(maxTermCredits(plan)).isLessThanOrEqualTo(11);
        assertThat(plan.get("warnings")).isEmpty();
    }

    @Test
    void boundary_preferenceThatCannotBeMetIsWarned() throws Exception {
        // 54 credits in 4 terms cannot stay at 6 per term: planning every course (medium) wins over the preference.
        mvc.perform(put("/api/planning/students/student3/preferences").with(httpBasic("student3", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"maxCreditsPerTerm\":6}"))
                .andExpect(status().isOk());
        JsonNode plan = plan("student3", "student3", "");
        assertThat(termOf(plan)).hasSize(10);
        assertThat(plan.get("warnings")).isNotEmpty()
                .allSatisfy(w -> assertThat(w.asText()).contains("more than the preferred 6"));
    }

    private static int maxTermCredits(JsonNode plan) {
        int max = 0;
        for (JsonNode t : plan.get("terms")) {
            max = Math.max(max, t.get("credits").asInt());
        }
        return max;
    }

    @Test
    void invalid_preferenceAboveTheCreditLimit() throws Exception {
        mvc.perform(put("/api/planning/students/student3/preferences").with(httpBasic("student3", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"maxCreditsPerTerm\":31}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("INVALID_PREFERENCE"));
    }

    @Test
    void invalid_termsOutOfRange() throws Exception {
        for (String terms : List.of("0", "9")) {
            mvc.perform(get("/api/planning/students/student3/plan?terms=" + terms).with(httpBasic("student3", PASSWORD)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").value("INVALID_TERMS"));
        }
    }

    @Test
    void invalid_unknownStudent() throws Exception {
        mvc.perform(get("/api/planning/students/nobody/plan").with(httpBasic("admin", PASSWORD)))
                .andExpect(status().isNotFound());
    }

    @Test
    void unauthorized_onlyTheStudentTheAdvisorAndTheAdmin() throws Exception {
        plan("teacher1", "student3", "");   // advisor of all sample students
        plan("admin", "student3", "");
        for (String caller : List.of("student4", "teacher2")) {
            mvc.perform(get("/api/planning/students/student3/plan").with(httpBasic(caller, PASSWORD)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error").value("FORBIDDEN"));
        }
        mvc.perform(put("/api/planning/students/student3/preferences").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"maxCreditsPerTerm\":10}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/planning/students/student3/plan")).andExpect(status().isUnauthorized());
    }

    @Test
    void boundary_aTermAlreadyRunningIsNotPlanned() throws Exception {
        clock.set(java.time.Instant.parse("2027-03-01T00:00:00Z"));   // spring term 2027 running
        assertThat(plan("student3", "student3", "").get("firstTerm").asText()).isEqualTo("2027-FALL");
        clock.set(java.time.Instant.parse("2027-07-15T00:00:00Z"));   // summer break
        assertThat(plan("student3", "student3", "").get("firstTerm").asText()).isEqualTo("2027-FALL");
        clock.set(java.time.Instant.parse("2027-01-10T00:00:00Z"));   // autumn term 2026 still running
        assertThat(plan("student3", "student3", "").get("firstTerm").asText()).isEqualTo("2027-SPRING");
    }

    @Test
    void normal_everyCourseOfTheCurriculumAppearsOnce() throws Exception {
        JsonNode plan = plan("student3", "student3", "?terms=8");
        Set<String> seen = new HashSet<>();
        for (JsonNode t : plan.get("terms")) {
            for (JsonNode c : t.get("courses")) {
                assertThat(seen.add(c.get("code").asText())).isTrue();
            }
        }
        assertThat(seen).hasSize(10);
    }
}
