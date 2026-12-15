package com.figlms.advising;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

/** REQ-ADV-12: the site administrator assigns, changes and removes advisors through {@code /api/advising}. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class AdvisorAssignmentTest {

    static final String PASSWORD = "test-password";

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

    ResultActions assign(String caller, String advisor, String... students) throws Exception {
        String advisorJson = advisor == null ? "null" : "\"" + advisor + "\"";
        String list = String.join(",", java.util.Arrays.stream(students).map(s -> "\"" + s + "\"").toList());
        return mvc.perform(put("/api/advising/advisor-assignments").with(httpBasic(caller, PASSWORD))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"advisor\":" + advisorJson + ",\"students\":[" + list + "]}"));
    }

    @Test
    void normal_adminSeesEveryAccountButAdminsWithTheirAdvisor() throws Exception {
        mvc.perform(get("/api/advising/advisor-assignments").with(httpBasic("admin", PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].username").value(not(hasItem("admin"))))
                .andExpect(jsonPath("$[?(@.username=='student3')].advisor.username").value(hasItem("teacher1")))
                .andExpect(jsonPath("$[?(@.username=='teacher1')].adviseeCount").value(hasItem(5)))
                .andExpect(jsonPath("$[?(@.username=='teacher2')].adviseeCount").value(hasItem(0)));
    }

    @Test
    void normal_changeTheAdvisorAndBothSidesSeeIt() throws Exception {
        clock.set("2026-12-01T09:00:00Z");
        assign("admin", "teacher2", "student3", "student4")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].advisor.username").value("teacher2"))
                .andExpect(jsonPath("$[0].assignedBy").value("admin"))
                .andExpect(jsonPath("$[0].assignedAt").value("2026-12-01T09:00:00Z"));

        mvc.perform(get("/api/advising/advising").with(httpBasic("student3", PASSWORD)))
                .andExpect(jsonPath("$.advisor.username").value("teacher2"));
        mvc.perform(get("/api/advising/advising").with(httpBasic("teacher2", PASSWORD)))
                .andExpect(jsonPath("$.advisees[*].username").value(
                        org.hamcrest.Matchers.contains("student3", "student4")));
        mvc.perform(get("/api/advising/advising").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(jsonPath("$.advisees[*].username").value(
                        org.hamcrest.Matchers.contains("student1", "student2", "student5")));
    }

    @Test
    void normal_removeTheAdvisor() throws Exception {
        assign("admin", null, "student5").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].advisor").doesNotExist());
        mvc.perform(get("/api/advising/advising").with(httpBasic("student5", PASSWORD)))
                .andExpect(jsonPath("$.advisor").doesNotExist());
        // Without an advisor nobody can approve the request (REQ-ADV-10).
        mvc.perform(put("/api/advising/courses/MATH101/approval").with(httpBasic("teacher2", PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content("{\"required\":true}")).andExpect(status().isOk());
        mvc.perform(post("/api/advising/approvals").with(httpBasic("student5", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"course\":\"MATH101\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("NO_ADVISOR"));
    }

    @Test
    void normal_aPendingRequestMovesToTheNewAdvisor() throws Exception {
        mvc.perform(put("/api/advising/courses/MATH101/approval").with(httpBasic("teacher2", PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content("{\"required\":true}")).andExpect(status().isOk());
        String created = mvc.perform(post("/api/advising/approvals").with(httpBasic("student4", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"course\":\"MATH101\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        assign("admin", "teacher2", "student4").andExpect(status().isOk());

        mvc.perform(post("/api/advising/approvals/" + id + "/decision").with(httpBasic("teacher1", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"approved\":true}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("NOT_ADVISOR"));
        mvc.perform(get("/api/advising/approvals").with(httpBasic("teacher2", PASSWORD)))
                .andExpect(jsonPath("$[*].id").value(hasItem((int) id)));
        mvc.perform(post("/api/advising/approvals/" + id + "/decision").with(httpBasic("teacher2", PASSWORD))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"approved\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
    }

    @Test
    void boundary_assigningTheSameAdvisorAgainChangesNothing() throws Exception {
        assign("admin", "teacher1", "student3").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].advisor.username").value("teacher1"))
                // The sample data has no assignment time; an unchanged row keeps it that way.
                .andExpect(jsonPath("$[0].assignedAt").doesNotExist());
    }

    @Test
    void unauthorized_onlyTheSiteAdministrator() throws Exception {
        mvc.perform(get("/api/advising/advisor-assignments").with(httpBasic("teacher1", PASSWORD)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FORBIDDEN"));
        assign("teacher1", "teacher1", "student3").andExpect(status().isForbidden());
        assign("student3", "teacher2", "student3").andExpect(status().isForbidden());
        mvc.perform(get("/api/advising/advisor-assignments")).andExpect(status().isUnauthorized());
    }

    @Test
    void invalid_unknownUsersAndEmptyLists() throws Exception {
        assign("admin", "nobody", "student3").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("UNKNOWN_USER"));
        assign("admin", "teacher2", "student3", "nobody").andExpect(status().isNotFound());
        assign("admin", "teacher2").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("NO_STUDENTS"));
        // Nothing of a refused call was kept.
        mvc.perform(get("/api/advising/advising").with(httpBasic("student3", PASSWORD)))
                .andExpect(jsonPath("$.advisor.username").value("teacher1"));
    }

    @Test
    void invalid_selfAdminAndTheTwoGroups() throws Exception {
        assign("admin", "teacher2", "teacher2").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("ADVISOR_IS_STUDENT"));
        assign("admin", "teacher2", "admin").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("CANNOT_ADVISE_ADMIN"));
        // student1 has an advisor, so they cannot advise.
        assign("admin", "student1", "student3").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ADVISOR_HAS_ADVISOR"));
        // teacher1 advises five students, so they cannot get an advisor.
        assign("admin", "teacher2", "teacher1").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("STUDENT_IS_ADVISOR"));
    }

    @Test
    void invalid_suspendedAdvisor() throws Exception {
        mvc.perform(put("/api/identity/users/teacher2/suspended").with(httpBasic("admin", PASSWORD))
                .contentType(MediaType.APPLICATION_JSON).content("{\"suspended\":true}")).andExpect(status().isOk());
        assign("admin", "teacher2", "student3").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("ADVISOR_SUSPENDED"));
    }
}
