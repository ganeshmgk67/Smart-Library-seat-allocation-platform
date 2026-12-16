package com.libraryos.controller;

import com.libraryos.dto.Dtos.*;
import com.libraryos.model.User;
import com.libraryos.service.AuthService;
import com.libraryos.service.SeatService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/seats")
public class SeatController {

    private final SeatService seatService;
    private final AuthService authService;

    public SeatController(SeatService seatService, AuthService authService) {
        this.seatService = seatService;
        this.authService = authService;
    }

    @GetMapping
    public List<SeatDto> listSeats(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(required = false) Integer floor,
            @RequestParam(required = false) Integer zone,
            @RequestParam(required = false) Instant startTime,
            @RequestParam(required = false) Integer duration,
            @RequestParam(required = false) Boolean power,
            @RequestParam(required = false) Boolean quiet,
            @RequestParam(required = false) Boolean favoritesOnly
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return seatService.listSeats(user, floor, zone, startTime, duration, power, quiet, favoritesOnly);
    }

    @GetMapping("/{id}/timeline")
    public List<TimelineBlockDto> timeline(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return seatService.getSeatDayTimeline(user, id, date);
    }
}
