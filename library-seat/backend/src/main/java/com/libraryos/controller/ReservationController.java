package com.libraryos.controller;

import com.libraryos.dto.Dtos.*;
import com.libraryos.model.User;
import com.libraryos.service.AuthService;
import com.libraryos.service.ReservationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ReservationService reservationService;
    private final AuthService authService;

    public ReservationController(ReservationService reservationService, AuthService authService) {
        this.reservationService = reservationService;
        this.authService = authService;
    }

    @PostMapping
    public ResponseEntity<ReservationDto> create(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @Valid @RequestBody CreateReservationRequest req
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return ResponseEntity.status(HttpStatus.CREATED).body(reservationService.createReservation(user, req));
    }

    @GetMapping("/mine")
    public List<ReservationDto> mine(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return reservationService.getMyReservations(user);
    }

    @PostMapping("/{id}/check-in")
    public ReservationDto checkIn(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @Valid @RequestBody CheckInRequest req
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return reservationService.checkIn(user, id, req.code());
    }

    @PostMapping("/{id}/extend")
    public ReservationDto extend(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return reservationService.extendBooking(user, id);
    }

    @PostMapping("/{id}/end-early")
    public ReservationDto endEarly(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id
    ) {
        User user = authService.requireAuthenticated(authHeader);
        return reservationService.endEarly(user, id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> cancel(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id
    ) {
        User user = authService.requireAuthenticated(authHeader);
        reservationService.cancel(user, id);
        return ResponseEntity.noContent().build();
    }
}
