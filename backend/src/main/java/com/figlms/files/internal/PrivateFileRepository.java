package com.figlms.files.internal;

import static com.figlms.Sql.instant;
import static com.figlms.Sql.nullableLong;
import static com.figlms.Sql.ts;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

/** The {@code fil_private_folder} table (V16). */
@Repository
class PrivateFileRepository {

    record FolderRow(long id, long userId, Long parentId, String name, Instant timeCreated) {

        boolean root() {
            return parentId == null;
        }
    }

    private final JdbcClient jdbc;

    PrivateFileRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<FolderRow> root(long userId) {
        return jdbc.sql("SELECT * FROM fil_private_folder WHERE user_id = ? AND parent_id IS NULL ORDER BY id")
                .param(userId).query(PrivateFileRepository::folder).list().stream().findFirst();
    }

    Optional<FolderRow> find(long id) {
        return jdbc.sql("SELECT * FROM fil_private_folder WHERE id = ?").param(id).query(PrivateFileRepository::folder).optional();
    }

    List<FolderRow> children(long parentId) {
        return jdbc.sql("SELECT * FROM fil_private_folder WHERE parent_id = ? ORDER BY LOWER(name), id").param(parentId)
                .query(PrivateFileRepository::folder).list();
    }

    List<FolderRow> ofUser(long userId) {
        return jdbc.sql("SELECT * FROM fil_private_folder WHERE user_id = ? ORDER BY id").param(userId)
                .query(PrivateFileRepository::folder).list();
    }

    boolean nameTaken(long parentId, String name, long exceptId) {
        return jdbc.sql("SELECT COUNT(*) FROM fil_private_folder WHERE parent_id = ? AND LOWER(name) = LOWER(?) AND id <> ?")
                .params(parentId, name, exceptId).query(Integer.class).single() > 0;
    }

    long insert(long userId, Long parentId, String name, Instant now) {
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO fil_private_folder (user_id, parent_id, name, time_created) VALUES (?, ?, ?, ?)")
                .params(userId, parentId, name, ts(now)).update(keys, "id");
        return keys.getKey().longValue();
    }

    void rename(long id, String name) {
        jdbc.sql("UPDATE fil_private_folder SET name = ? WHERE id = ?").params(name, id).update();
    }

    void move(long id, long parentId) {
        jdbc.sql("UPDATE fil_private_folder SET parent_id = ? WHERE id = ?").params(parentId, id).update();
    }

    void delete(long id) {
        jdbc.sql("DELETE FROM fil_private_folder WHERE id = ?").param(id).update();
    }

    private static FolderRow folder(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new FolderRow(rs.getLong("id"), rs.getLong("user_id"), nullableLong(rs, "parent_id"), rs.getString("name"),
                instant(rs, "time_created"));
    }
}
