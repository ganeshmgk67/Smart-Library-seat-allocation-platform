package com.libraryos.controller;

import com.libraryos.dto.Dtos.PublicStatusDto;
import com.libraryos.service.SeatService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final SeatService seatService;

    public PublicController(SeatService seatService) {
        this.seatService = seatService;
    }

    @GetMapping("/status")
    public PublicStatusDto status() {
        return seatService.getPublicStatus();
    }
}
