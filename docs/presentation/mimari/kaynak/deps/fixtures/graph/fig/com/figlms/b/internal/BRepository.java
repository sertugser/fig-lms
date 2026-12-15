package com.figlms.b.internal;

@Repository
class BRepository {
    String name(long id) {
        return jdbc.sql("SELECT name FROM b_x WHERE id = ?").query();
    }
}
