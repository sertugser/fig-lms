package com.figlms.calendar;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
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

/** REQ-CAL-01..03: user, course and site events through {@code /api/calendar}. */
@SpringBootTest(properties = "spring.profiles.active=test")
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class CalendarEventsTest {

    static final String PASSWORD = "test-password";
    static final String DECEMBER = "/api/calendar/events?from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z";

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

    ResultActions call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String user,
            String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request.with(httpBasic(user, PASSWORD)));
    }

    JsonNode create(String user, String body) throws Exception {
        return json.readTree(call(post("/api/calendar/events"), user, body).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
    }

    @Test
    void normal_userEventsAreTheirOwnersOnly() throws Exception {
        JsonNode created = create("student3",
                "{\"type\":\"USER\",\"name\":\"Study group\",\"location\":\"Library\",\"start\":\"2026-12-10T14:00:00Z\",\"durationMinutes\":90}");
        long id = created.get(0).get("id").asLong();
        call(get(DECEMBER), "student3", null)
                .andExpect(jsonPath("$[0].name").value("Study group"))
                .andExpect(jsonPath("$[0].end").value("2026-12-10T15:30:00Z"))
                .andExpect(jsonPath("$[0].canEdit").value(true));
        call(get(DECEMBER), "student4", null).andExpect(jsonPath("$[*].id").value(not(hasItem((int) id))));
        call(get("/api/calendar/events/" + id), "student4", null).andExpect(status().isNotFound());
        call(put("/api/calendar/events/" + id), "student4", "{\"name\":\"x\"}").andExpect(status().isNotFound());
        call(put("/api/calendar/events/" + id), "student3", "{\"name\":\"Study group (moved)\",\"start\":\"2026-12-11T14:00:00Z\"}")
                .andExpect(jsonPath("$[0].name").value("Study group (moved)"))
                .andExpect(jsonPath("$[0].start").value("2026-12-11T14:00:00Z"));
        call(delete("/api/calendar/events/" + id), "student3", null).andExpect(jsonPath("$.deleted").value(1));
        call(get(DECEMBER), "student3", null).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void normal_courseEventsForEveryoneEnrolledEditedByStaff() throws Exception {
        long id = create("teacher1", "{\"type\":\"COURSE\",\"course\":\"CS101\",\"name\":\"Midterm review\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .get(0).get("id").asLong();
        call(get(DECEMBER), "student1", null)
                .andExpect(jsonPath("$[0].course").value("CS101"))
                .andExpect(jsonPath("$[0].canEdit").value(false));
        // student4 is in CS101, teacher2 is not.
        call(get(DECEMBER), "student4", null).andExpect(jsonPath("$[*].id").value(hasItem((int) id)));
        call(get(DECEMBER), "teacher2", null).andExpect(jsonPath("$[*].id").value(not(hasItem((int) id))));
        call(put("/api/calendar/events/" + id), "student1", "{\"name\":\"x\"}").andExpect(status().isForbidden());
        call(delete("/api/calendar/events/" + id), "teacher1", null).andExpect(status().isOk());
    }

    @Test
    void normal_siteEventsForEveryoneByTheAdmin() throws Exception {
        create("admin", "{\"type\":\"SITE\",\"name\":\"New year holiday\",\"start\":\"2026-12-31T21:00:00Z\",\"durationMinutes\":1440}");
        call(get(DECEMBER), "student5", null).andExpect(jsonPath("$[*].name").value(hasItem("New year holiday")));
        call(get(DECEMBER), "teacher2", null).andExpect(jsonPath("$[*].type").value(hasItem("SITE")));
        // The event overlaps January, so a January window shows it too.
        call(get("/api/calendar/events?from=2027-01-01T00:00:00Z&to=2027-02-01T00:00:00Z"), "student5", null)
                .andExpect(jsonPath("$[*].name").value(hasItem("New year holiday")));
    }

    @Test
    void normal_weeklySeriesChangedAndDeletedTogether() throws Exception {
        JsonNode series = create("student3",
                "{\"name\":\"Lab\",\"start\":\"2026-12-01T10:00:00Z\",\"durationMinutes\":60,\"repeats\":4}");
        call(get(DECEMBER), "student3", null)
                .andExpect(jsonPath("$[*].start").value(contains("2026-12-01T10:00:00Z", "2026-12-08T10:00:00Z",
                        "2026-12-15T10:00:00Z", "2026-12-22T10:00:00Z")))
                .andExpect(jsonPath("$[0].seriesSize").value(4));
        long second = series.get(1).get("id").asLong();
        // Moving the series by an hour moves every event.
        call(put("/api/calendar/events/" + second + "?series=true"), "student3", "{\"start\":\"2026-12-08T11:00:00Z\",\"name\":\"Lab B\"}")
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].start").value("2026-12-01T11:00:00Z"))
                .andExpect(jsonPath("$[3].name").value("Lab B"));
        // One event alone.
        call(delete("/api/calendar/events/" + second), "student3", null).andExpect(jsonPath("$.deleted").value(1));
        call(delete("/api/calendar/events/" + series.get(0).get("id").asLong() + "?series=true"), "student3", null)
                .andExpect(jsonPath("$.deleted").value(3));
    }

    @Test
    void unauthorized_typesNeedTheirCapability() throws Exception {
        call(post("/api/calendar/events"), "student1", "{\"type\":\"COURSE\",\"course\":\"CS101\",\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(status().isForbidden());
        call(post("/api/calendar/events"), "teacher2", "{\"type\":\"COURSE\",\"course\":\"CS101\",\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(status().isForbidden());
        call(post("/api/calendar/events"), "teacher1", "{\"type\":\"SITE\",\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(status().isForbidden());
        call(get("/api/calendar/options"), "teacher1", null)
                .andExpect(jsonPath("$.site").value(false))
                .andExpect(jsonPath("$.courses[*].shortname").value(contains("CS101", "CS201")));
        call(get("/api/calendar/options"), "student1", null).andExpect(jsonPath("$.courses.length()").value(0));
        call(get("/api/calendar/options"), "admin", null).andExpect(jsonPath("$.site").value(true));
        call(get(DECEMBER), "nobody", null).andExpect(status().isUnauthorized());
    }

    @Test
    void invalid_eventFields() throws Exception {
        String base = "/api/calendar/events";
        call(post(base), "student1", "{\"name\":\" \",\"start\":\"2026-12-15T09:00:00Z\"}").andExpect(jsonPath("$.error").value("NAME_REQUIRED"));
        call(post(base), "student1", "{\"name\":\"x\"}").andExpect(jsonPath("$.error").value("START_REQUIRED"));
        call(post(base), "student1", "{\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\",\"durationMinutes\":-5}")
                .andExpect(jsonPath("$.error").value("INVALID_DURATION"));
        call(post(base), "student1", "{\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\",\"repeats\":53}")
                .andExpect(jsonPath("$.error").value("INVALID_REPEATS"));
        call(post(base), "student1", "{\"type\":\"PARTY\",\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(jsonPath("$.error").value("INVALID_EVENT_TYPE"));
        call(post(base), "teacher1", "{\"type\":\"COURSE\",\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}")
                .andExpect(jsonPath("$.error").value("COURSE_REQUIRED"));
        call(get("/api/calendar/events?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z"), "student1", null)
                .andExpect(jsonPath("$.error").value("INVALID_WINDOW"));
        long id = create("student1", "{\"name\":\"x\",\"start\":\"2026-12-15T09:00:00Z\"}").get(0).get("id").asLong();
        call(put(base + "/" + id), "student1", "{\"type\":\"SITE\"}").andExpect(jsonPath("$.error").value("TYPE_CANNOT_CHANGE"));
    }
}
