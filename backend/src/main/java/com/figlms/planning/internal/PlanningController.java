package com.figlms.planning.internal;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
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
 * GET /students/{username}/preferences      {maxCreditsPerTerm}               the same
 * PUT /students/{username}/preferences      {maxCreditsPerTerm} (null clears)  the student, site admin
 * </pre>
 */
@RestController
@RequestMapping("/api/planning")
class PlanningController {

    private final StudyPlanner planner;

    PlanningController(StudyPlanner planner) {
        this.planner = planner;
    }

    @GetMapping("/students/{username}/plan")
    StudyPlanner.PlanView plan(@PathVariable String username, @RequestParam(required = false) Integer terms,
            Authentication caller) {
        return planner.plan(caller.getName(), username, terms);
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
}
