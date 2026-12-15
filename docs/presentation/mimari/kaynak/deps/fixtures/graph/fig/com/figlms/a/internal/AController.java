package com.figlms.a.internal;

@RestController
@RequestMapping("/api/a")
class AController {
    private final AService service;

    AController(AService service) {
        this.service = service;
    }

    @GetMapping("/things/{id}")
    String thing(@PathVariable long id) {
        return service.find(id);
    }

    @PostMapping("/things")
    String other() {
        return "x";
    }
}
