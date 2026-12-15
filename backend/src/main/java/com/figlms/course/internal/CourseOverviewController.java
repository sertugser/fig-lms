package com.figlms.course.internal;

import com.figlms.ApiException;
import com.figlms.course.api.CourseSummary;
import com.figlms.identity.api.Role;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code GET /api/course/admin/courses} (REQ-CRS-16): every course of the site for the site administrator, who is
 * enrolled in none, so "My courses" is empty for them. Moodle's admin finds them under Site administration, Courses,
 * Manage courses and categories.
 */
@RestController
@RequestMapping("/api/course/admin")
class CourseOverviewController {

    /** One course as the administrator's overview shows it. */
    record CourseOverview(String shortname, String fullname, String category, boolean visible, Instant startdate,
            Instant enddate, List<String> teachers, int students) {
    }

    private final CourseRepository repository;
    private final UserDirectory users;

    CourseOverviewController(CourseRepository repository, UserDirectory users) {
        this.repository = repository;
        this.users = users;
    }

    @GetMapping("/courses")
    @Transactional(readOnly = true)
    List<CourseOverview> courses(Authentication caller) {
        if (!users.require(caller.getName()).siteAdmin()) {
            throw ApiException.forbidden("FORBIDDEN", "Only the site administrator sees every course.");
        }
        Map<Long, String> categories = repository.categories().stream()
                .collect(Collectors.toMap(CourseRepository.CategoryRow::id, CourseRepository.CategoryRow::name));
        return repository.courses().stream()
                .sorted(Comparator.comparing(CourseSummary::shortname))
                .map(c -> new CourseOverview(c.shortname(), c.fullname(), categories.getOrDefault(c.categoryId(), ""),
                        c.visible(), c.startdate(), c.enddate(), teachers(c.id()),
                        repository.usersWithRole(c.id(), Role.STUDENT).size()))
                .toList();
    }

    private List<String> teachers(long courseId) {
        return java.util.stream.Stream.of(Role.EDITING_TEACHER, Role.TEACHER)
                .flatMap(role -> repository.usersWithRole(courseId, role).stream())
                .distinct()
                .map(users::findById)
                .flatMap(java.util.Optional::stream)
                .map(UserAccount::fullName)
                .toList();
    }
}
