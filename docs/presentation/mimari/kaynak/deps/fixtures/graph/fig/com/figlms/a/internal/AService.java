package com.figlms.a.internal;

import com.figlms.b.api.BLookup;

@Service
class AService {
    private final ARepository repo;
    private final BLookup lookup;
    private final CService other;

    String find(long id) {
        return repo.load(id) + lookup.name(id) + label(id);
    }

    private String label(long id) {
        return "#" + id;
    }

    String unused() {
        return other.run();
    }
}
