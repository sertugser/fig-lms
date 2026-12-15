package com.figlms.b.internal;

import com.figlms.b.api.BLookup;

@Service
class DefaultBLookup implements BLookup {
    private final BRepository repo;

    public String name(long id) {
        return repo.name(id);
    }
}
