package com.figlms.calendar.internal;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Calendar events, under {@code /api/calendar} (REQ-CAL-01..03).
 *
 * <pre>
 * GET    /events?from=&to=             the caller's user events, site events and events of their courses (at most 400 days)
 * GET    /events/{id}
 * GET    /options                      which event types the caller may add, and in which courses
 * POST   /events                       {type, name, description, location, course, start, durationMinutes, repeats}  201
 * PUT    /events/{id}?series=true|false   change one event or its whole weekly series
 * DELETE /events/{id}?series=true|false   answers {deleted}
 * </pre>
 */
@RestController
@RequestMapping("/api/calendar")
class CalendarController {

    private final CalendarService service;

    CalendarController(CalendarService service) {
        this.service = service;
    }

    @GetMapping("/events")
    List<CalendarService.EventView> list(@RequestParam Instant from, @RequestParam Instant to, Authentication caller) {
        return service.list(caller.getName(), from, to);
    }

    @GetMapping("/events/{id}")
    CalendarService.EventView get(@PathVariable long id, Authentication caller) {
        return service.get(caller.getName(), id);
    }

    @GetMapping("/options")
    CalendarService.Options options(Authentication caller) {
        return service.options(caller.getName());
    }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.CREATED)
    List<CalendarService.EventView> create(@RequestBody CalendarService.EventInput body, Authentication caller) {
        return service.create(caller.getName(), body);
    }

    @PutMapping("/events/{id}")
    List<CalendarService.EventView> update(@PathVariable long id, @RequestParam(defaultValue = "false") boolean series,
            @RequestBody CalendarService.EventInput body, Authentication caller) {
        return service.update(caller.getName(), id, body, series);
    }

    @DeleteMapping("/events/{id}")
    Map<String, Integer> delete(@PathVariable long id, @RequestParam(defaultValue = "false") boolean series,
            Authentication caller) {
        return Map.of("deleted", service.delete(caller.getName(), id, series));
    }
}
