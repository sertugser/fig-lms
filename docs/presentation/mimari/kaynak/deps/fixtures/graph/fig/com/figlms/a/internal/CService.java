package com.figlms.a.internal;

@Service
class CService {
    String run() {
        return jdbc.sql("SELECT * FROM c_y").query();
    }
}
