package com.figlms.files.internal;

import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * The caller's private files (REQ-FIL-08), under {@code /api/files/private}. Every answer is the listing of the
 * folder concerned; downloads go through {@code GET /api/files/{id}} (owner only).
 *
 * <pre>
 * GET    ?folder={id}                       a folder (default: the top folder), its path and the quota
 * POST   /files?folder={id}&overwrite=      multipart files                     409 FILE_EXISTS unless overwrite
 * PUT    /files/{id}                        {filename, folderId}  rename and/or move
 * DELETE /files/{id}
 * POST   /folders                           {parentId, name}
 * PUT    /folders/{id}                      {name, parentId}      rename and/or move
 * DELETE /folders/{id}                      with everything in it
 * </pre>
 */
@RestController
@RequestMapping("/api/files/private")
class PrivateFileController {

    private final PrivateFileService service;

    PrivateFileController(PrivateFileService service) {
        this.service = service;
    }

    @GetMapping
    PrivateFileService.Listing list(@RequestParam(required = false) Long folder, Authentication caller) {
        return service.list(caller.getName(), folder);
    }

    @PostMapping(path = "/files", consumes = "multipart/form-data")
    PrivateFileService.Listing upload(@RequestParam(required = false) Long folder,
            @RequestParam(defaultValue = "false") boolean overwrite,
            @RequestPart(name = "files", required = false) List<MultipartFile> files, Authentication caller) {
        return service.upload(caller.getName(), folder, files, overwrite);
    }

    @PutMapping("/files/{id}")
    PrivateFileService.Listing changeFile(@PathVariable long id, @RequestBody PrivateFileService.FileChange body,
            Authentication caller) {
        return service.changeFile(caller.getName(), id, body);
    }

    @DeleteMapping("/files/{id}")
    PrivateFileService.Listing deleteFile(@PathVariable long id, Authentication caller) {
        return service.deleteFile(caller.getName(), id);
    }

    @PostMapping("/folders")
    PrivateFileService.Listing createFolder(@RequestBody PrivateFileService.FolderInput body, Authentication caller) {
        return service.createFolder(caller.getName(), body);
    }

    @PutMapping("/folders/{id}")
    PrivateFileService.Listing changeFolder(@PathVariable long id, @RequestBody PrivateFileService.FolderChange body,
            Authentication caller) {
        return service.changeFolder(caller.getName(), id, body);
    }

    @DeleteMapping("/folders/{id}")
    PrivateFileService.Listing deleteFolder(@PathVariable long id, Authentication caller) {
        return service.deleteFolder(caller.getName(), id);
    }
}
