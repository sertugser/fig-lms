package com.figlms.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** REQ-PLN-11: the whole curriculum of a student, with what is done, what is running and the grades. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class StudentCurriculumTest {

    static final String PASSWORD = "test-password";

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    JsonNode curriculum(String caller, String student) throws Exception {
        String body = mvc.perform(get("/api/planning/students/" + student + "/curriculum").with(httpBasic(caller, PASSWORD)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    static Map<String, JsonNode> byCode(JsonNode curriculum) {
        Map<String, JsonNode> courses = new HashMap<>();
        curriculum.get("courses").forEach(c -> courses.put(c.get("code").asText(), c));
        return courses;
    }

    @Test
    void student1_has_cs101_completed_with_its_grade_and_cs201_running() throws Exception {
        JsonNode view = curriculum("student1", "student1");
        Map<String, JsonNode> courses = byCode(view);

        assertThat(courses).hasSize(10);
        assertThat(view.get("totalCredits").asInt()).isEqualTo(54);
        assertThat(view.get("completedCredits").asInt()).isEqualTo(6);
        assertThat(view.get("inProgressCredits").asInt()).isEqualTo(6);

        JsonNode cs101 = courses.get("CS101");
        assertThat(cs101.get("state").asText()).isEqualTo("COMPLETED");
        assertThat(cs101.get("term").asText()).isEqualTo("2026-FALL");
        assertThat(cs101.get("grade").asDouble()).isEqualTo(85.0);

        assertThat(courses.get("CS201").get("state").asText()).isEqualTo("IN_PROGRESS");
        assertThat(courses.get("CS201").get("term").asText()).isEqualTo("2026-FALL");

        JsonNode cs301 = courses.get("CS301");
        assertThat(cs301.get("state").asText()).isEqualTo("NOT_TAKEN");
        assertThat(cs301.get("term").isNull()).isTrue();
        assertThat(cs301.get("offered").asText()).isEqualTo("FALL");
        assertThat(cs301.get("prerequisites")).extracting(JsonNode::asText).containsExactly("CS202", "CS220");
    }

    @Test
    void the_advisor_and_the_admin_may_read_it_another_student_may_not() throws Exception {
        assertThat(curriculum("teacher1", "student4").get("student").asText()).isEqualTo("student4");
        assertThat(byCode(curriculum("admin", "student4")).get("MATH101").get("state").asText()).isEqualTo("IN_PROGRESS");

        mvc.perform(get("/api/planning/students/student1/curriculum").with(httpBasic("student2", PASSWORD)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("FORBIDDEN"));
        mvc.perform(get("/api/planning/students/student1/curriculum")).andExpect(status().isUnauthorized());
    }
}
