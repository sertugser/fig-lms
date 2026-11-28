package com.figlms.planning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.figlms.TestClock;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** REQ-PLN-03: the planner uses the same term credit limit as enrolment (REQ-ADV-11), here lowered to 11. */
@SpringBootTest(properties = { "spring.profiles.active=test", "fig.advising.term-credit-limit=11" })
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class StudyPlannerCreditLimitTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Test
    void boundary_noTermGoesOverTheLimitAndTheRestIsReported() throws Exception {
        String body = mvc.perform(get("/api/planning/students/student3/plan").with(httpBasic("student3", "test-password")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode plan = json.readTree(body);
        assertThat(plan.get("creditLimit").asInt()).isEqualTo(11);
        StudyPlannerTest.assertValid(plan, 11, Set.of());
        // 54 credits cannot fit into 4 x 11 = 44: something is left out, each with a reason.
        assertThat(plan.get("unplanned")).isNotEmpty();
        plan.get("unplanned").forEach(u -> assertThat(u.get("reason").asText())
                .isIn("CREDIT_LIMIT", "NO_TERM_LEFT", "PREREQUISITE_NOT_PLANNED"));
    }
}
