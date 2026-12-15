package com.figlms.files;

import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** REQ-FIL-08: private files in folders, owner only, quota, and copying one into a course file resource. */
@SpringBootTest(properties = {"spring.profiles.active=test", "fig.files.private-quota=1KB"})
@AutoConfigureMockMvc
@Import(TestClock.Config.class)
@Transactional
class PrivateFilesTest {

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

    ResultActions upload(String user, Long folder, boolean overwrite, MockMultipartFile... files) throws Exception {
        var request = multipart("/api/files/private/files");
        for (MockMultipartFile f : files) {
            request.file(f);
        }
        if (folder != null) {
            request.param("folder", String.valueOf(folder));
        }
        request.param("overwrite", String.valueOf(overwrite));
        return mvc.perform(request.with(httpBasic(user, PASSWORD)));
    }

    static MockMultipartFile file(String name, String content) {
        return new MockMultipartFile("files", name, "text/plain", content.getBytes());
    }

    ResultActions call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, String user,
            String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mvc.perform(request.with(httpBasic(user, PASSWORD)));
    }

    JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    @Test
    void normal_uploadIntoFoldersAndOnlyTheOwnerDownloads() throws Exception {
        JsonNode root = read(call(get("/api/files/private"), "student3", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.files.length()").value(0))
                .andExpect(jsonPath("$.quotaBytes").value(1024)));
        long rootId = root.get("folderId").asLong();
        JsonNode withFolder = read(call(post("/api/files/private/folders"), "student3", "{\"name\":\"Notes\"}")
                .andExpect(jsonPath("$.folders[0].name").value("Notes")));
        long notes = withFolder.get("folders").get(0).get("id").asLong();

        JsonNode listing = read(upload("student3", notes, false, file("week1.txt", "hello"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.folderName").value("Notes"))
                .andExpect(jsonPath("$.path[*].id").value(contains((int) rootId, (int) notes)))
                .andExpect(jsonPath("$.files[0].filename").value("week1.txt"))
                .andExpect(jsonPath("$.usedBytes").value(5)));
        long fileId = listing.get("files").get(0).get("id").asLong();

        call(get("/api/files/" + fileId), "student3", null).andExpect(status().isOk()).andExpect(content().string("hello"));
        call(get("/api/files/" + fileId), "student4", null).andExpect(status().isNotFound());
        call(get("/api/files/" + fileId), "admin", null).andExpect(status().isNotFound());
        // Somebody else's folder does not exist for the caller.
        call(get("/api/files/private?folder=" + notes), "student4", null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("FOLDER_NOT_FOUND"));
        call(delete("/api/files/private/files/" + fileId), "student4", null).andExpect(status().isNotFound());
    }

    @Test
    void normal_renameMoveAndDelete() throws Exception {
        long rootId = read(call(get("/api/files/private"), "student4", null)).get("folderId").asLong();
        long archive = read(call(post("/api/files/private/folders"), "student4", "{\"name\":\"Archive\"}"))
                .get("folders").get(0).get("id").asLong();
        long fileId = read(upload("student4", null, false, file("draft.txt", "abc"))).get("files").get(0).get("id").asLong();

        call(put("/api/files/private/files/" + fileId), "student4", "{\"filename\":\"final.txt\",\"folderId\":" + archive + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.files.length()").value(0));
        call(get("/api/files/private?folder=" + archive), "student4", null)
                .andExpect(jsonPath("$.files[0].filename").value("final.txt"));
        call(put("/api/files/private/folders/" + archive), "student4", "{\"name\":\"Old\"}")
                .andExpect(jsonPath("$.folders[0].name").value("Old"));
        call(put("/api/files/private/folders/" + rootId), "student4", "{\"name\":\"x\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("ROOT_FOLDER"));
        // Deleting a folder takes its files with it; the quota is free again.
        call(delete("/api/files/private/folders/" + archive), "student4", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.folders.length()").value(0))
                .andExpect(jsonPath("$.usedBytes").value(0));
        call(get("/api/files/" + fileId), "student4", null).andExpect(status().isNotFound());
    }

    @Test
    void boundary_quotaAndOverwrite() throws Exception {
        upload("student5", null, false, file("a.txt", "x".repeat(1000))).andExpect(status().isOk());
        upload("student5", null, false, file("b.txt", "x".repeat(25))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("QUOTA_EXCEEDED"));
        // Exactly at the quota is allowed.
        upload("student5", null, false, file("b.txt", "x".repeat(24))).andExpect(status().isOk());
        upload("student5", null, false, file("a.txt", "y")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("FILE_EXISTS"));
        // Replacing a file counts only the difference.
        upload("student5", null, true, file("a.txt", "y".repeat(1000))).andExpect(status().isOk())
                .andExpect(jsonPath("$.usedBytes").value(1024));
    }

    @Test
    void invalid_folderNamesAndMoves() throws Exception {
        call(post("/api/files/private/folders"), "student3", "{\"name\":\"  \"}").andExpect(jsonPath("$.error").value("INVALID_FOLDER_NAME"));
        long a = read(call(post("/api/files/private/folders"), "student3", "{\"name\":\"A\"}")).get("folders").get(0).get("id").asLong();
        call(post("/api/files/private/folders"), "student3", "{\"name\":\"a\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("FOLDER_EXISTS"));
        long b = read(call(post("/api/files/private/folders"), "student3", "{\"parentId\":" + a + ",\"name\":\"B\"}"))
                .get("folders").get(0).get("id").asLong();
        call(put("/api/files/private/folders/" + a), "student3", "{\"parentId\":" + b + "}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("FOLDER_INTO_ITSELF"));
        upload("student3", null, false).andExpect(jsonPath("$.error").value("NO_FILES"));
        call(get("/api/files/private"), "nobody", null).andExpect(status().isUnauthorized());
    }

    @Test
    void normal_teacherPutsAPrivateFileIntoACourseResource() throws Exception {
        long fileId = read(upload("teacher1", null, false, file("syllabus.txt", "CS101 plan"))).get("files").get(0).get("id").asLong();
        String created = call(post("/api/activity/courses/CS101/activities"), "teacher1", "{\"type\":\"RESOURCE\",\"name\":\"Syllabus\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long resource = json.readTree(created).get("id").asLong();

        JsonNode files = read(call(post("/api/activity/activities/" + resource + "/files/private"), "teacher1",
                "{\"fileIds\":[" + fileId + "]}").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].filename").value("syllabus.txt")));
        long copy = files.get(0).get("id").asLong();
        call(get("/api/files/" + copy), "student1", null).andExpect(status().isOk()).andExpect(content().string("CS101 plan"));
        // The private original stays private.
        call(get("/api/files/" + fileId), "student1", null).andExpect(status().isNotFound());
        // Someone else's private file cannot be copied in.
        long other = read(upload("teacher2", null, false, file("secret.txt", "s"))).get("files").get(0).get("id").asLong();
        call(post("/api/activity/activities/" + resource + "/files/private"), "teacher1", "{\"fileIds\":[" + other + "]}")
                .andExpect(status().isNotFound());
    }
}
