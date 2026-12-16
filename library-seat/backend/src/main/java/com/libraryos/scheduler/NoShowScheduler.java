package com.libraryos.scheduler;

import com.libraryos.service.ReservationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Runs every minute to mark overdue check-ins as NO_SHOW, record strikes,
 * and complete finished study sessions using the Asia/Kolkata Clock.
 */
@Component
public class NoShowScheduler {

    private static final Logger log = LoggerFactory.getLogger(NoShowScheduler.class);
    private final ReservationService reservationService;

    public NoShowScheduler(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @Scheduled(fixedRate = 60_000, initialDelay = 15_000)
    public void sweepExpiredBookings() {
        int noShows = reservationService.releaseOverdueNoShows();
        int completed = reservationService.completeFinishedSessions();
        if (noShows > 0 || completed > 0) {
            log.info("Scheduler sweep complete: noShowsReleased={} sessionsCompleted={}", noShows, completed);
        }
    }
}
