package com.figlms.course.internal;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Course announcements (REQ-CRS-11), under {@code /api/course}.
 *
 * <pre>
 * GET  /courses/{shortname}/announcements?limit=20   newest first          anyone who may enter the course
 * POST /courses/{shortname}/announcements            {subject, message}    mod/forum:addnews; 201
 * GET  /announcements?limit=10                       newest first, from the caller's active courses
 * </pre>
 */
@RestController
@RequestMapping("/api/course")
class AnnouncementController {

    record NewAnnouncement(String subject, String message) {
    }

    private final AnnouncementService service;

    AnnouncementController(AnnouncementService service) {
        this.service = service;
    }

    @GetMapping("/courses/{shortname}/announcements")
    List<AnnouncementService.AnnouncementView> inCourse(@PathVariable String shortname,
            @RequestParam(defaultValue = "20") int limit, Authentication caller) {
        return service.inCourse(caller.getName(), shortname, limit);
    }

    @PostMapping("/courses/{shortname}/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    AnnouncementService.AnnouncementView post(@PathVariable String shortname, @RequestBody NewAnnouncement body,
            Authentication caller) {
        return service.post(caller.getName(), shortname, body.subject(), body.message());
    }

    @GetMapping("/announcements")
    List<AnnouncementService.AnnouncementView> inMyCourses(@RequestParam(defaultValue = "10") int limit,
            Authentication caller) {
        return service.inMyCourses(caller.getName(), limit);
    }
}
