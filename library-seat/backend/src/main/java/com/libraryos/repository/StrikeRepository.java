package com.libraryos.repository;

import com.libraryos.model.Strike;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.List;

public interface StrikeRepository extends JpaRepository<Strike, Long> {
    long countByUserIdAndResetByAdminFalseAndCreatedAtGreaterThanEqual(Long userId, Instant since);
    List<Strike> findByUserIdAndResetByAdminFalse(Long userId);
}
