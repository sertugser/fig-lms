package com.figlms.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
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

/** REQ-PLN-16: the site administrator and advisors edit the curriculum; the planner uses the edited one. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class CurriculumEditorTest {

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

    ResultActions add(String caller, String body) throws Exception {
        return mvc.perform(post("/api/planning/curriculum").with(httpBasic(caller, PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    ResultActions change(String caller, String code, String body) throws Exception {
        return mvc.perform(put("/api/planning/curriculum/" + code).with(httpBasic(caller, PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    JsonNode plan(String student, String query) throws Exception {
        return json.readTree(mvc.perform(get("/api/planning/students/" + student + "/plan" + query).with(httpBasic(student, PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    @Test
    void normal_everyoneReadsTheCurriculumOnlyEditorsMayChangeIt() throws Exception {
        mvc.perform(get("/api/planning/curriculum").with(httpBasic("student1", PASSWORD))).andExpect(status().isOk())
                .andExpect(jsonPath("$.canEdit").value(false)).andExpect(jsonPath("$.courses.length()").value(10))
                .andExpect(jsonPath("$.totalCredits").value(54));
        mvc.perform(get("/api/planning/curriculum").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(jsonPath("$.canEdit").value(true));
        mvc.perform(get("/api/planning/curriculum").with(httpBasic("admin", PASSWORD)))
                .andExpect(jsonPath("$.canEdit").value(true));
        add("student1", "{\"code\":\"CS330\",\"title\":\"X\",\"credits\":5,\"offered\":\"BOTH\",\"difficulty\":2}")
                .andExpect(status().isForbidden());
    }

    @Test
    void normal_anAddedCourseIsPlanned() throws Exception {
        add("admin", "{\"code\":\"cs330\",\"title\":\"Machine Learning\",\"credits\":6,\"offered\":\"FALL\",\"difficulty\":3,"
                + "\"prerequisites\":[\"CS202\",\"MATH201\"]}").andExpect(status().isOk())
                .andExpect(jsonPath("$.courses.length()").value(11)).andExpect(jsonPath("$.totalCredits").value(60));
        JsonNode plan = plan("student3", "?terms=8");
        assertThat(plan.get("valid").asBoolean()).isTrue();
        String term = null;
        for (JsonNode t : plan.get("terms")) {
            for (JsonNode c : t.get("courses")) {
                if (c.get("code").asText().equals("CS330")) {
                    term = t.get("term").asText();
                }
            }
        }
        assertThat(term).endsWith("-FALL");
    }

    @Test
    void normal_aChangedTermIsUsedByThePlanner() throws Exception {
        // CS210 becomes an autumn course: the plan no longer puts it into a spring term.
        change("teacher1", "CS210", "{\"title\":\"Databases\",\"credits\":5,\"offered\":\"FALL\",\"difficulty\":2,"
                + "\"prerequisites\":[\"CS101\"]}").andExpect(status().isOk());
        JsonNode plan = plan("student3", "");
        for (JsonNode t : plan.get("terms")) {
            for (JsonNode c : t.get("courses")) {
                if (c.get("code").asText().equals("CS210")) {
                    assertThat(t.get("term").asText()).endsWith("-FALL");
                }
            }
        }
    }

    @Test
    void invalid_badCoursesAreRefused() throws Exception {
        add("admin", "{\"code\":\"CS101\",\"title\":\"X\",\"credits\":5,\"offered\":\"BOTH\",\"difficulty\":2}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("CODE_TAKEN"));
        add("admin", "{\"code\":\"1X\",\"title\":\"X\",\"credits\":5,\"offered\":\"BOTH\",\"difficulty\":2}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CODE"));
        add("admin", "{\"code\":\"CS330\",\"title\":\"X\",\"credits\":31,\"offered\":\"BOTH\",\"difficulty\":2}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_CURRICULUM_CREDITS"));
        add("admin", "{\"code\":\"CS330\",\"title\":\"X\",\"credits\":5,\"offered\":\"SUMMER\",\"difficulty\":2}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_OFFERED"));
        add("admin", "{\"code\":\"CS330\",\"title\":\"X\",\"credits\":5,\"offered\":\"BOTH\",\"difficulty\":2,\"prerequisites\":[\"NOPE\"]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_PREREQUISITE"));
        // CS101 needing CS201, which needs CS101.
        change("admin", "CS101", "{\"title\":\"Intro\",\"credits\":6,\"offered\":\"BOTH\",\"difficulty\":1,\"prerequisites\":[\"CS201\"]}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("PREREQUISITE_CYCLE"));
        change("admin", "NOPE", "{\"title\":\"X\",\"credits\":5,\"offered\":\"BOTH\",\"difficulty\":2}")
                .andExpect(status().isNotFound());
    }

    @Test
    void boundary_deletingIsRefusedForPrerequisitesAndLinkedCourses() throws Exception {
        mvc.perform(delete("/api/planning/curriculum/CS202").with(httpBasic("admin", PASSWORD)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("COURSE_IS_PREREQUISITE"));
        mvc.perform(delete("/api/planning/curriculum/CS301").with(httpBasic("admin", PASSWORD)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.courses.length()").value(9));
        // CS201 is a course of the course module; remove what needs it first, it is still refused.
        change("admin", "CS202", "{\"title\":\"Algorithms\",\"credits\":6,\"offered\":\"SPRING\",\"difficulty\":3,\"prerequisites\":[\"MATH101\"]}")
                .andExpect(status().isOk());
        change("admin", "CS310", "{\"title\":\"Software Engineering\",\"credits\":5,\"offered\":\"FALL\",\"difficulty\":2,\"prerequisites\":[\"CS210\"]}")
                .andExpect(status().isOk());
        mvc.perform(delete("/api/planning/curriculum/CS201").with(httpBasic("admin", PASSWORD)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("COURSE_LINKED"));
    }
}
