package com.figlms.course.internal;

import com.figlms.course.api.CourseSummary;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/course/courses/{shortname}/...}: course settings after creation, sections and groups.
 *
 * <pre>
 * PUT    /courses/{c}                               names, category, dates, visibility, grades, options   moodle/course:update
 * GET    /courses/{c}/sections                      sections the caller may see                            course access
 * POST   /courses/{c}/sections                      add a section at the end                               moodle/course:update
 * PUT    /courses/{c}/sections/{n}                  {name, summary, visible}                               moodle/course:update
 * DELETE /courses/{c}/sections/{n}                  the last section, when empty                           moodle/course:update
 * GET    /courses/{c}/groups                        groups the caller may see, with members                moodle/course:viewparticipants
 * POST   /courses/{c}/groups                        {name, description}                                    moodle/course:managegroups
 * PUT    /courses/{c}/groups/{id}                   {name, description}                                    moodle/course:managegroups
 * DELETE /courses/{c}/groups/{id}                                                                          moodle/course:managegroups
 * PUT    /courses/{c}/groups/{id}/members           {usernames: []}                                        moodle/course:managegroups
 * </pre>
 */
@RestController
@RequestMapping("/api/course/courses/{shortname}")
class CourseStructureController {

    private final CourseSettingsService settings;
    private final SectionService sections;
    private final GroupService groups;

    CourseStructureController(CourseSettingsService settings, SectionService sections, GroupService groups) {
        this.settings = settings;
        this.sections = sections;
        this.groups = groups;
    }

    @PutMapping
    CourseSummary edit(@PathVariable String shortname, @RequestBody CourseSettingsService.CourseEdit body, Authentication caller) {
        return settings.edit(caller.getName(), shortname, body);
    }

    @GetMapping("/sections")
    List<SectionService.SectionView> sections(@PathVariable String shortname, Authentication caller) {
        return sections.list(caller.getName(), shortname);
    }

    @PostMapping("/sections")
    @ResponseStatus(HttpStatus.CREATED)
    SectionService.SectionView addSection(@PathVariable String shortname, Authentication caller) {
        return sections.add(caller.getName(), shortname);
    }

    @PutMapping("/sections/{section}")
    SectionService.SectionView updateSection(@PathVariable String shortname, @PathVariable int section,
            @RequestBody SectionService.SectionChange body, Authentication caller) {
        return sections.update(caller.getName(), shortname, section, body);
    }

    @DeleteMapping("/sections/{section}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteSection(@PathVariable String shortname, @PathVariable int section, Authentication caller) {
        sections.delete(caller.getName(), shortname, section);
    }

    @GetMapping("/groups")
    List<GroupService.GroupView> groups(@PathVariable String shortname, Authentication caller) {
        return groups.list(caller.getName(), shortname);
    }

    @PostMapping("/groups")
    @ResponseStatus(HttpStatus.CREATED)
    GroupService.GroupView createGroup(@PathVariable String shortname, @RequestBody GroupService.GroupInput body,
            Authentication caller) {
        return groups.create(caller.getName(), shortname, body);
    }

    @PutMapping("/groups/{id}")
    GroupService.GroupView updateGroup(@PathVariable String shortname, @PathVariable long id,
            @RequestBody GroupService.GroupInput body, Authentication caller) {
        return groups.update(caller.getName(), shortname, id, body);
    }

    @DeleteMapping("/groups/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteGroup(@PathVariable String shortname, @PathVariable long id, Authentication caller) {
        groups.delete(caller.getName(), shortname, id);
    }

    @PutMapping("/groups/{id}/members")
    GroupService.GroupView setMembers(@PathVariable String shortname, @PathVariable long id,
            @RequestBody GroupService.MembersInput body, Authentication caller) {
        return groups.setMembers(caller.getName(), shortname, id, body);
    }
}
