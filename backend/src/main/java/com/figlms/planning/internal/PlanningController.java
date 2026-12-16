package com.figlms.planning.internal;

import org.springframework.security.core.Authentication;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/planning/...}: the study planner.
 *
 * <pre>
 * GET /students/{username}/plan?terms=4     plan for the next 1..8 terms     the student, their advisor, site admin
 * GET /students/{username}/curriculum       every course with its state       the same
 * GET /students/{username}/preferences      settings                          the same
 * PUT /students/{username}/preferences      {maxCreditsPerTerm, terms, spreadHardCourses, goal, skippedTerms}
 *                                                                            the student, site admin
 * PUT /students/{username}/pins/{code}      {term}: fix the course there      the student, site admin
 * DELETE /students/{username}/pins/{code}   let the planner choose again      the student, site admin
 * GET /students                             students whose plans I may open   everyone logged in
 * GET /curriculum                           every course with its rules       everyone logged in
 * POST /curriculum                          add a course                      site admin, advisors
 * PUT /curriculum/{code}                    change a course                   site admin, advisors
 * DELETE /curriculum/{code}                 remove a course                   site admin, advisors
 * </pre>
 */
@RestController
@RequestMapping("/api/planning")
class PlanningController {

    private final StudyPlanner planner;
    private final StudentCurriculum curriculum;
    private final CurriculumEditor editor;

    PlanningController(StudyPlanner planner, StudentCurriculum curriculum, CurriculumEditor editor) {
        this.planner = planner;
        this.curriculum = curriculum;
        this.editor = editor;
    }

    @GetMapping("/students/{username}/plan")
    StudyPlanner.PlanView plan(@PathVariable String username, @RequestParam(required = false) Integer terms,
            Authentication caller) {
        return planner.plan(caller.getName(), username, terms);
    }

    @GetMapping("/students/{username}/curriculum")
    StudentCurriculum.CurriculumView curriculum(@PathVariable String username, Authentication caller) {
        return curriculum.of(caller.getName(), username);
    }

    @GetMapping("/students/{username}/preferences")
    StudyPlanner.Preferences preferences(@PathVariable String username, Authentication caller) {
        return planner.preferences(caller.getName(), username);
    }

    @PutMapping("/students/{username}/preferences")
    StudyPlanner.Preferences setPreferences(@PathVariable String username, @RequestBody StudyPlanner.Preferences body,
            Authentication caller) {
        return planner.setPreferences(caller.getName(), username, body);
    }

    @PutMapping("/students/{username}/pins/{code}")
    Map<String, String> pin(@PathVariable String username, @PathVariable String code,
            @RequestBody StudyPlanner.PinRequest body, Authentication caller) {
        return planner.pin(caller.getName(), username, code, body);
    }

    @DeleteMapping("/students/{username}/pins/{code}")
    Map<String, String> unpin(@PathVariable String username, @PathVariable String code, Authentication caller) {
        return planner.unpin(caller.getName(), username, code);
    }

    @GetMapping("/students")
    StudyPlanner.StudentsView students(Authentication caller) {
        return planner.students(caller.getName());
    }

    @GetMapping("/curriculum")
    CurriculumEditor.CurriculumView curriculum(Authentication caller) {
        return editor.curriculum(caller.getName());
    }

    @PostMapping("/curriculum")
    CurriculumEditor.CurriculumView addCourse(@RequestBody CurriculumEditor.CourseRequest body, Authentication caller) {
        return editor.create(caller.getName(), body);
    }

    @PutMapping("/curriculum/{code}")
    CurriculumEditor.CurriculumView changeCourse(@PathVariable String code, @RequestBody CurriculumEditor.CourseRequest body,
            Authentication caller) {
        return editor.update(caller.getName(), code, body);
    }

    @DeleteMapping("/curriculum/{code}")
    CurriculumEditor.CurriculumView removeCourse(@PathVariable String code, Authentication caller) {
        return editor.delete(caller.getName(), code);
    }
}
