package com.figlms.course;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

/** REQ-CRS-16: the site administrator sees every course with its category, teachers and students. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
class CourseOverviewTest {

    @Autowired
    MockMvc mvc;

    @Test
    void normal_theAdminSeesEveryCourseWithTeachersAndStudents() throws Exception {
        mvc.perform(get("/api/course/admin/courses").with(httpBasic("admin", "test-password"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(Matchers.greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$[?(@.shortname == 'CS101')].category").isNotEmpty())
                .andExpect(jsonPath("$[?(@.shortname == 'CS101')].teachers[0]").isNotEmpty())
                .andExpect(jsonPath("$[?(@.shortname == 'CS101')].students").value(Matchers.contains(Matchers.greaterThan(0))));
    }

    @Test
    void unauthorized_othersAreRefused() throws Exception {
        mvc.perform(get("/api/course/admin/courses").with(httpBasic("student1", "test-password"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/course/admin/courses").with(httpBasic("teacher1", "test-password"))).andExpect(status().isForbidden());
    }
}
