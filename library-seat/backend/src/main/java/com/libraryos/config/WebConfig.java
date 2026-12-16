package com.libraryos.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.IOException;
import java.util.Arrays;

/**
 * Localhost-only CORS allowlist, baseline security headers, and safe SLF4J
 * request logging (never logs bodies, passwords, Authorization headers, or codes).
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Value("${libraryos.cors.allowed-origins}")
    private String allowedOrigins;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        String[] origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toArray(String[]::new);

        registry.addMapping("/api/**")
                .allowedOrigins(origins)
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("Authorization", "Content-Type", "Accept")
                .exposedHeaders("Retry-After")
                .allowCredentials(true)
                .maxAge(3600);
    }

    @Component
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public static class SecurityHeadersAndLoggingFilter extends OncePerRequestFilter {

        private static final Logger log = LoggerFactory.getLogger("com.libraryos.http");

        @Override
        protected void doFilterInternal(HttpServletRequest request,
                                        HttpServletResponse response,
                                        FilterChain filterChain) throws ServletException, IOException {
            // Baseline security headers
            response.setHeader("X-Content-Type-Options", "nosniff");
            response.setHeader("X-Frame-Options", "DENY");
            response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
            response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

            long startMs = System.currentTimeMillis();
            try {
                filterChain.doFilter(request, response);
            } finally {
                long durationMs = System.currentTimeMillis() - startMs;
                String uri = request.getRequestURI();
                if (uri.startsWith("/api/")) {
                    log.info("method={} path={} status={} durationMs={}",
                            request.getMethod(), uri, response.getStatus(), durationMs);
                }
            }
        }
    }
}
