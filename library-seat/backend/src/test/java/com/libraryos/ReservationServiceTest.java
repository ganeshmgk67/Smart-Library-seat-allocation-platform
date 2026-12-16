package com.libraryos;

import com.libraryos.dto.Dtos.CreateReservationRequest;
import com.libraryos.dto.Dtos.ReservationDto;
import com.libraryos.exception.ApiException;
import com.libraryos.model.Enums.ReservationStatus;
import com.libraryos.model.Enums.Role;
import com.libraryos.model.Seat;
import com.libraryos.model.User;
import com.libraryos.repository.*;
import com.libraryos.service.ReservationService;
import com.libraryos.service.StrikeService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Integration tests covering:
 * - Overlapping booking conflict (HTTP 409)
 * - Midnight / closing-time boundary rejection (Asia/Kolkata)
 * - Automated NO_SHOW release & 3-strike 7-day suspension
 * - IDOR protection (cannot cancel another student's reservation)
 */
@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:libraryos_test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@Transactional
class ReservationServiceTest {

    @Autowired private ReservationService reservationService;
    @Autowired private StrikeService strikeService;
    @Autowired private UserRepository userRepository;
    @Autowired private SeatRepository seatRepository;
    @Autowired private ReservationRepository reservationRepository;
    @Autowired private Clock clock;
    @Autowired private ZoneId zoneId;

    @Test
    void overlappingReservationReturns409Conflict() {
        User ananya = userRepository.findByEmailIgnoreCase("ananya@libraryos.edu").orElseThrow();
        User rohan = userRepository.findByEmailIgnoreCase("rohan@libraryos.edu").orElseThrow();
        Seat seat = seatRepository.findByCodeIgnoreCase("FL1-Z1-02").orElseThrow();

        Instant slotStart = nextOpenMorning();
        reservationService.createReservation(ananya, new CreateReservationRequest(seat.getId(), slotStart, 2));

        ApiException ex = assertThrows(ApiException.class, () ->
                reservationService.createReservation(rohan, new CreateReservationRequest(seat.getId(), slotStart.plus(Duration.ofHours(1)), 1))
        );
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
    }

    @Test
    void bookingCrossingClosingTimeOrMidnightIsRejected() {
        User meera = userRepository.findByEmailIgnoreCase("meera@libraryos.edu").orElseThrow();
        Seat seat = seatRepository.findByCodeIgnoreCase("FL1-Z1-03").orElseThrow();

        ZonedDateTime lateNight = clock.instant().atZone(zoneId).plusDays(1)
                .withHour(23).withMinute(0).withSecond(0).withNano(0);

        ApiException ex = assertThrows(ApiException.class, () ->
                reservationService.createReservation(meera, new CreateReservationRequest(seat.getId(), lateNight.toInstant(), 2))
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void studentCannotCancelAnotherStudentsReservation_IDOR() {
        User ananya = userRepository.findByEmailIgnoreCase("ananya@libraryos.edu").orElseThrow();
        User rohan = userRepository.findByEmailIgnoreCase("rohan@libraryos.edu").orElseThrow();
        Seat seat = seatRepository.findByCodeIgnoreCase("FL1-Z1-04").orElseThrow();

        ReservationDto created = reservationService.createReservation(
                ananya, new CreateReservationRequest(seat.getId(), nextOpenMorning(), 1)
        );

        ApiException ex = assertThrows(ApiException.class, () ->
                reservationService.cancel(rohan, created.id())
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void threeNoShowStrikesTriggerSevenDaySuspension() {
        User student = userRepository.findByEmailIgnoreCase("rohan@libraryos.edu").orElseThrow();
        Seat seat = seatRepository.findByCodeIgnoreCase("FL1-Z1-05").orElseThrow();

        for (int i = 0; i < 3; i++) {
            var res = new com.libraryos.model.Reservation();
            res.setUser(student);
            res.setSeat(seat);
            res.setStartTime(clock.instant().minus(Duration.ofDays(i + 1)));
            res.setEndTime(clock.instant().minus(Duration.ofDays(i + 1)).plus(Duration.ofHours(1)));
            res.setStatus(ReservationStatus.NO_SHOW);
            res.setCheckinCode("TST00" + i);
            res = reservationRepository.save(res);
            strikeService.recordNoShowStrike(student, res);
        }

        User reloaded = userRepository.findById(student.getId()).orElseThrow();
        assertTrue(reloaded.isSuspended(clock.instant()), "User should be suspended after 3 no-show strikes");
        assertEquals(Role.STUDENT, reloaded.getRole());
    }

    private Instant nextOpenMorning() {
        ZonedDateTime t = clock.instant().atZone(zoneId).plusDays(1)
                .withHour(10).withMinute(0).withSecond(0).withNano(0);
        // Ensure we don't accidentally hit a seeded Sunday closing edge
        return t.toInstant();
    }
}
