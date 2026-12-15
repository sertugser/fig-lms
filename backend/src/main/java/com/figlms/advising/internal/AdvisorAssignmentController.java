package com.figlms.advising.internal;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Advisor assignment for the site administrator (REQ-ADV-12), under {@code /api/advising}.
 *
 * <pre>
 * GET /advisor-assignments     every account but site admins, with advisor, assigned at/by, number of advisees
 * PUT /advisor-assignments     {advisor, students: []}  advisor null removes; all or nothing; answers the changed rows
 * </pre>
 */
@RestController
@RequestMapping("/api/advising/advisor-assignments")
class AdvisorAssignmentController {

    private final AdvisorAssignmentService service;

    AdvisorAssignmentController(AdvisorAssignmentService service) {
        this.service = service;
    }

    @GetMapping
    List<AdvisorAssignmentService.Assignee> overview(Authentication caller) {
        return service.overview(caller.getName());
    }

    @PutMapping
    List<AdvisorAssignmentService.Assignee> assign(@RequestBody AdvisorAssignmentService.AssignmentChange body,
            Authentication caller) {
        return service.assign(caller.getName(), body);
    }
}
