package com.figlms.files.internal;

import com.figlms.ApiException;
import com.figlms.files.api.FileNames;
import com.figlms.files.api.FileStore;
import com.figlms.files.api.PrivateFiles;
import com.figlms.files.api.StoredFile;
import com.figlms.files.internal.PrivateFileRepository.FolderRow;
import com.figlms.identity.api.UserAccount;
import com.figlms.identity.api.UserDirectory;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * Private files (REQ-FIL-08, Moodle's "Private files" with {@code moodle/user:manageownfiles}): every user keeps their
 * own files in folders, within a quota (Moodle {@code userquota}, 100 MB by default), and nobody else may read them.
 * From there a teacher can put a file into a course file resource (REQ-ACT-04).
 */
@Service
@Transactional
class PrivateFileService implements PrivateFiles {

    static final String COMPONENT = "user";
    static final String AREA = "private";
    /** Most folder levels below the root. */
    static final int MAX_DEPTH = 10;

    record FolderRef(long id, String name) {
    }

    record FolderView(long id, String name, int files, int folders, Instant timeCreated) {
    }

    record FileView(long id, String filename, String mimetype, long size, Instant timeCreated, String url) {
    }

    /** One folder with what is in it, the way to it from the root, and the quota. */
    record Listing(long folderId, String folderName, List<FolderRef> path, List<FolderView> folders,
            List<FileView> files, long usedBytes, long quotaBytes, long maxUploadBytes) {
    }

    record FolderInput(Long parentId, String name) {
    }

    record FileChange(String filename, Long folderId) {
    }

    record FolderChange(String name, Long parentId) {
    }

    private final PrivateFileRepository folders;
    private final FileRepository fileRows;
    private final FileStore store;
    private final FilesProperties properties;
    private final UserDirectory users;
    private final Clock clock;

    PrivateFileService(PrivateFileRepository folders, FileRepository fileRows, FileStore store,
            FilesProperties properties, UserDirectory users, Clock clock) {
        this.folders = folders;
        this.fileRows = fileRows;
        this.store = store;
        this.properties = properties;
        this.users = users;
        this.clock = clock;
    }

    // ---- reading

    Listing list(String caller, Long folderId) {
        UserAccount user = users.require(caller);
        FolderRow folder = folderId == null ? root(user.id()) : ownFolder(user.id(), folderId);
        return listing(user.id(), folder);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<StoredFile> ownedBy(long userId, long fileId) {
        return store.find(fileId).filter(f -> COMPONENT.equals(f.component()) && AREA.equals(f.area()))
                .filter(f -> folders.find(f.itemId()).map(FolderRow::userId).filter(u -> u == userId).isPresent());
    }

    // ---- files

    Listing upload(String caller, Long folderId, List<MultipartFile> uploads, boolean overwrite) {
        UserAccount user = users.require(caller);
        FolderRow folder = folderId == null ? root(user.id()) : ownFolder(user.id(), folderId);
        List<MultipartFile> files = uploads == null ? List.of() : uploads.stream().filter(u -> !u.isEmpty()).toList();
        if (files.isEmpty()) {
            throw ApiException.invalid("NO_FILES", "Choose at least one file.");
        }
        long max = store.maxUploadBytes(0, 0);
        long adding = 0;
        long replaced = 0;
        Set<String> names = new HashSet<>();
        for (MultipartFile upload : files) {
            String name = FileNames.clean(upload.getOriginalFilename());
            if (name.isEmpty()) {
                throw ApiException.invalid("INVALID_FILENAME", "Invalid file name");
            }
            if (upload.getSize() > max) {
                throw ApiException.invalid("FILE_TOO_LARGE", name + " is larger than the maximum size of " + max + " bytes.");
            }
            if (!names.add(name.toLowerCase(java.util.Locale.ROOT))) {
                throw ApiException.invalid("DUPLICATE_FILENAME", "Two files are called " + name + ".");
            }
            Optional<StoredFile> existing = fileRows.find(COMPONENT, AREA, folder.id(), name);
            if (existing.isPresent()) {
                if (!overwrite) {
                    throw ApiException.conflict("FILE_EXISTS", "A file called " + name + " is already in this folder.");
                }
                replaced += existing.get().size();
            }
            adding += upload.getSize();
        }
        long used = usedBytes(user.id());
        long quota = properties.privateQuota().toBytes();
        if (used - replaced + adding > quota) {
            throw ApiException.invalid("QUOTA_EXCEEDED",
                    "The files would use " + (used - replaced + adding) + " bytes, more than your quota of " + quota + " bytes.");
        }
        for (MultipartFile upload : files) {
            try (InputStream in = upload.getInputStream()) {
                String type = upload.getContentType();
                store.store(COMPONENT, AREA, folder.id(), upload.getOriginalFilename(),
                        type == null || type.isBlank() ? "application/octet-stream" : type, in, user.id());
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        return listing(user.id(), folder);
    }

    /** Renames a file and/or moves it to another of the caller's folders. */
    Listing changeFile(String caller, long fileId, FileChange change) {
        UserAccount user = users.require(caller);
        StoredFile file = ownedBy(user.id(), fileId).orElseThrow(PrivateFileService::fileNotFound);
        FolderRow target = change.folderId() == null ? ownFolder(user.id(), file.itemId()) : ownFolder(user.id(), change.folderId());
        String name = change.filename() == null ? file.filename() : FileNames.clean(change.filename().strip());
        if (name.isEmpty() || name.length() > 255) {
            throw ApiException.invalid("INVALID_FILENAME", "Invalid file name");
        }
        Optional<StoredFile> clash = fileRows.find(COMPONENT, AREA, target.id(), name).filter(f -> f.id() != file.id());
        if (clash.isPresent()) {
            throw ApiException.conflict("FILE_EXISTS", "A file called " + name + " is already in this folder.");
        }
        fileRows.move(file.id(), target.id(), name);
        return listing(user.id(), ownFolder(user.id(), file.itemId()));
    }

    Listing deleteFile(String caller, long fileId) {
        UserAccount user = users.require(caller);
        StoredFile file = ownedBy(user.id(), fileId).orElseThrow(PrivateFileService::fileNotFound);
        store.delete(file.id());
        return listing(user.id(), ownFolder(user.id(), file.itemId()));
    }

    // ---- folders

    Listing createFolder(String caller, FolderInput input) {
        UserAccount user = users.require(caller);
        FolderRow parent = input.parentId() == null ? root(user.id()) : ownFolder(user.id(), input.parentId());
        if (depth(parent) >= MAX_DEPTH) {
            throw ApiException.invalid("FOLDER_TOO_DEEP", "Folders can be nested at most " + MAX_DEPTH + " levels deep.");
        }
        String name = folderName(input.name());
        if (folders.nameTaken(parent.id(), name, 0)) {
            throw ApiException.conflict("FOLDER_EXISTS", "A folder called " + name + " is already here.");
        }
        folders.insert(user.id(), parent.id(), name, clock.instant());
        return listing(user.id(), parent);
    }

    Listing changeFolder(String caller, long folderId, FolderChange change) {
        UserAccount user = users.require(caller);
        FolderRow folder = ownFolder(user.id(), folderId);
        if (folder.root()) {
            throw ApiException.invalid("ROOT_FOLDER", "The top folder cannot be renamed or moved.");
        }
        long parentId = folder.parentId();
        if (change.parentId() != null && change.parentId() != parentId) {
            FolderRow target = ownFolder(user.id(), change.parentId());
            for (FolderRow f = target; f != null; f = f.parentId() == null ? null : folders.find(f.parentId()).orElse(null)) {
                if (f.id() == folder.id()) {
                    throw ApiException.invalid("FOLDER_INTO_ITSELF", "A folder cannot be moved into itself.");
                }
            }
            parentId = target.id();
        }
        String name = change.name() == null ? folder.name() : folderName(change.name());
        if (folders.nameTaken(parentId, name, folder.id())) {
            throw ApiException.conflict("FOLDER_EXISTS", "A folder called " + name + " is already here.");
        }
        folders.rename(folder.id(), name);
        folders.move(folder.id(), parentId);
        return listing(user.id(), folders.find(parentId).orElseThrow());
    }

    /** Deletes the folder with every file and folder in it. */
    Listing deleteFolder(String caller, long folderId) {
        UserAccount user = users.require(caller);
        FolderRow folder = ownFolder(user.id(), folderId);
        if (folder.root()) {
            throw ApiException.invalid("ROOT_FOLDER", "The top folder cannot be deleted.");
        }
        List<FolderRow> all = subtree(folder);
        Collections.reverse(all);
        for (FolderRow f : all) {
            store.deleteArea(COMPONENT, AREA, f.id());
            folders.delete(f.id());
        }
        return listing(user.id(), folders.find(folder.parentId()).orElseThrow());
    }

    // ---- helpers

    private Listing listing(long userId, FolderRow folder) {
        List<FolderRef> path = new ArrayList<>();
        for (FolderRow f = folder; f != null; f = f.parentId() == null ? null : folders.find(f.parentId()).orElse(null)) {
            path.add(0, new FolderRef(f.id(), f.name()));
        }
        List<FolderView> children = folders.children(folder.id()).stream()
                .map(f -> new FolderView(f.id(), f.name(), fileRows.countIn(COMPONENT, AREA, f.id()),
                        folders.children(f.id()).size(), f.timeCreated()))
                .toList();
        List<FileView> files = store.list(COMPONENT, AREA, folder.id()).stream()
                .map(f -> new FileView(f.id(), f.filename(), f.mimetype(), f.size(), f.timeCreated(), "/api/files/" + f.id()))
                .toList();
        return new Listing(folder.id(), folder.name(), path, children, files, usedBytes(userId),
                properties.privateQuota().toBytes(), store.maxUploadBytes(0, 0));
    }

    private long usedBytes(long userId) {
        return fileRows.bytesIn(COMPONENT, AREA, folders.ofUser(userId).stream().map(FolderRow::id).toList());
    }

    /** The user's root folder, made on first use. */
    private FolderRow root(long userId) {
        return folders.root(userId).orElseGet(() -> folders.find(folders.insert(userId, null, "", clock.instant())).orElseThrow());
    }

    private FolderRow ownFolder(long userId, long folderId) {
        return folders.find(folderId).filter(f -> f.userId() == userId)
                .orElseThrow(() -> ApiException.notFound("FOLDER_NOT_FOUND", "There is no such folder."));
    }

    private int depth(FolderRow folder) {
        int depth = 0;
        for (FolderRow f = folder; f.parentId() != null; f = folders.find(f.parentId()).orElseThrow()) {
            depth++;
        }
        return depth;
    }

    private List<FolderRow> subtree(FolderRow folder) {
        List<FolderRow> result = new ArrayList<>();
        Deque<FolderRow> todo = new ArrayDeque<>(List.of(folder));
        while (!todo.isEmpty()) {
            FolderRow f = todo.pop();
            result.add(f);
            todo.addAll(folders.children(f.id()));
        }
        return result;
    }

    private static String folderName(String raw) {
        String name = FileNames.clean(raw == null ? "" : raw.strip());
        if (name.isEmpty() || name.length() > 255) {
            throw ApiException.invalid("INVALID_FOLDER_NAME", "Write a folder name without / \\ : and similar characters.");
        }
        return name;
    }

    private static ApiException fileNotFound() {
        return ApiException.notFound("FILE_NOT_FOUND", "Sorry, the requested file could not be found");
    }
}
