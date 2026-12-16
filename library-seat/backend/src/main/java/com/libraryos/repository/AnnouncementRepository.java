package com.libraryos.repository;

import com.libraryos.model.Enums.AnnouncementKind;
import com.libraryos.model.Announcement;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AnnouncementRepository extends JpaRepository<Announcement, Long> {
    List<Announcement> findByActiveTrueOrderByStartsAtDesc();
    boolean existsByActiveTrueAndKind(AnnouncementKind kind);
}
