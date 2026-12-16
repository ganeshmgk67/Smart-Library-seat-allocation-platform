package com.libraryos.repository;

import com.libraryos.model.Seat;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SeatRepository extends JpaRepository<Seat, Long> {
    Optional<Seat> findByCodeIgnoreCase(String code);
    List<Seat> findAllByOrderByFloorAscZoneAscCodeAsc();
}
