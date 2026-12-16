package com.libraryos.repository;

import com.libraryos.model.Enums.IssueStatus;
import com.libraryos.model.SeatIssue;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SeatIssueRepository extends JpaRepository<SeatIssue, Long> {
    List<SeatIssue> findAllByOrderByCreatedAtDesc();
    long countBySeatIdAndStatus(Long seatId, IssueStatus status);
    long countByStatus(IssueStatus status);
}
