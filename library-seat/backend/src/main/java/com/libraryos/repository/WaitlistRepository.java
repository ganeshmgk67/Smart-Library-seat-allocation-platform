package com.libraryos.repository;

import com.libraryos.model.Enums.WaitlistStatus;
import com.libraryos.model.WaitlistEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface WaitlistRepository extends JpaRepository<WaitlistEntry, Long> {
    Optional<WaitlistEntry> findFirstBySeatIdAndStatusOrderByCreatedAtAsc(Long seatId, WaitlistStatus status);
    List<WaitlistEntry> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<WaitlistEntry> findByStatusAndHoldExpiresAtLessThanEqual(WaitlistStatus status, Instant cutoff);
}
