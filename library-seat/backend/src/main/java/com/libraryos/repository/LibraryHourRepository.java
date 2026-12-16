package com.libraryos.repository;

import com.libraryos.model.*;
import com.libraryos.model.Enums.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface LibraryHourRepository extends JpaRepository<LibraryHour, Long> {
    Optional<LibraryHour> findByDayOfWeek(DayOfWeek dayOfWeek);
}
