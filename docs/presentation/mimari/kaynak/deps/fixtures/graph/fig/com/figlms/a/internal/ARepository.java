package com.figlms.a.internal;

@Repository
class ARepository {
    String load(long id) {
        return jdbc.sql("SELECT t.* FROM a_thing t JOIN a_part p ON p.t = t.id").query();
    }
}
