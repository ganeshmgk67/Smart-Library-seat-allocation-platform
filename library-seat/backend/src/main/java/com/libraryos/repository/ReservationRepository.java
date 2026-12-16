package com.libraryos.repository;

import com.libraryos.model.Enums.ReservationStatus;
import com.libraryos.model.Reservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

/**
 * Parameterized JPQL queries for conflict-safe overlap detection and quotas.
 */
public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    @Query("""
        SELECT r FROM Reservation r
        WHERE r.seat.id = :seatId
          AND r.status IN :statuses
          AND r.startTime < :endTime
          AND r.endTime > :startTime
        """)
    List<Reservation> findOverlappingSeatReservations(
            @Param("seatId") Long seatId,
            @Param("statuses") Collection<ReservationStatus> statuses,
            @Param("startTime") Instant startTime,
            @Param("endTime") Instant endTime
    );

    @Query("""
        SELECT r FROM Reservation r
        WHERE r.status IN :statuses
          AND r.startTime < :endTime
          AND r.endTime > :startTime
        """)
    List<Reservation> findActiveInWindow(
            @Param("statuses") Collection<ReservationStatus> statuses,
            @Param("startTime") Instant startTime,
            @Param("endTime") Instant endTime
    );

    @Query("""
        SELECT r FROM Reservation r
        WHERE r.seat.id = :seatId
          AND r.status IN :statuses
          AND r.startTime < :dayEnd
          AND r.endTime > :dayStart
        ORDER BY r.startTime ASC
        """)
    List<Reservation> findSeatDayBookings(
            @Param("seatId") Long seatId,
            @Param("statuses") Collection<ReservationStatus> statuses,
            @Param("dayStart") Instant dayStart,
            @Param("dayEnd") Instant dayEnd
    );

    List<Reservation> findByUserIdOrderByStartTimeDesc(Long userId);

    long countByUserIdAndStatusIn(Long userId, Collection<ReservationStatus> statuses);

    @Query("""
        SELECT r FROM Reservation r
        WHERE r.user.id = :userId
          AND r.status IN :statuses
          AND r.startTime >= :dayStart
          AND r.startTime < :dayEnd
        """)
    List<Reservation> findUserBookingsForDay(
            @Param("userId") Long userId,
            @Param("statuses") Collection<ReservationStatus> statuses,
            @Param("dayStart") Instant dayStart,
            @Param("dayEnd") Instant dayEnd
    );

    List<Reservation> findByStatusAndStartTimeLessThanEqual(ReservationStatus status, Instant cutoff);

    List<Reservation> findByStatusAndEndTimeLessThanEqual(ReservationStatus status, Instant cutoff);
}
