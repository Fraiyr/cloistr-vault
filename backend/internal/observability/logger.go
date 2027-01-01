package observability

import (
	"context"
	"fmt"
	"io"
	"log"
	"log/slog"
	"net/http"
	"os"
	"runtime/debug"
	"strings"
	"time"

	"git.aegis-hq.xyz/coldforge/cloistr-common/logsafe"
	"github.com/gin-gonic/gin"
)

var Logger *slog.Logger

// InitLogger sends every line of this process, the standard log package's too,
// through the shared cleaning to standard output, as JSON for the log store.
func InitLogger(level string) { InitLoggerTo(os.Stdout, level) }

// InitLoggerTo writes to w instead, so a test can read every line.
func InitLoggerTo(w io.Writer, level string) {
	l, err := logsafe.Level(level)
	Logger = slog.New(logsafe.New(w, l))
	slog.SetDefault(Logger)
	if err != nil {
		Warn("log level not understood", "error", err)
	}
}

// ServerErrorLog takes what net/http itself complains about; by default that
// goes to standard error and names the caller's address.
func ServerErrorLog() *log.Logger {
	return slog.NewLogLogger(Logger.Handler(), slog.LevelWarn)
}

// unmatched stands for every path that is no route of ours, the web page's own
// files included.
const unmatched = "unmatched"

// routeOf is the route a request matched, never its real path: a path is the
// client's to choose, so it may hold anything and there is no end of them.
func routeOf(c *gin.Context) string {
	if r := c.FullPath(); r != "" {
		return r
	}
	return unmatched
}

// LoggingMiddleware logs each request: its route, never the real path, the
// query or the address. Only a refusal names the network it came from.
func LoggingMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()

		status := c.Writer.Status()
		attrs := []slog.Attr{
			slog.String("method", knownMethod(c.Request.Method)),
			slog.String("route", routeOf(c)),
			slog.Int("status", status),
			slog.Int64("duration_ms", time.Since(start).Milliseconds()),
			slog.Int("body_size", c.Writer.Size()),
		}
		switch status {
		case http.StatusUnauthorized, http.StatusForbidden, http.StatusTooManyRequests:
			attrs = append(attrs, slog.String("client_net", logsafe.Network(c.ClientIP())))
		}
		if len(c.Errors) > 0 {
			attrs = append(attrs, slog.Int("errors", len(c.Errors)))
		}

		level := slog.LevelInfo
		if status >= 500 {
			level = slog.LevelError
		} else if status >= 400 {
			level = slog.LevelWarn
		}
		Logger.LogAttrs(context.Background(), level, "request", attrs...)
	}
}

// knownMethod keeps a method a client made up out of the line.
func knownMethod(m string) string {
	switch m {
	case http.MethodGet, http.MethodHead, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodOptions:
		return m
	}
	return "other"
}

// RecoveryMiddleware answers 500 to a request whose handler crashed. gin's own
// prints the request with its cookies when the connection broke.
func RecoveryMiddleware() gin.HandlerFunc {
	return gin.CustomRecoveryWithWriter(nil, func(c *gin.Context, rec any) {
		stack := string(debug.Stack())
		if _, own, ok := strings.Cut(stack, "panic("); ok {
			stack = own // what comes before is this function and gin's
		}
		Error("handler crashed", "route", routeOf(c), "error", fmt.Sprint(rec), "stack", stack)
		c.AbortWithStatus(http.StatusInternalServerError)
	})
}

// ShortKey is as much of a public key as a line may hold.
func ShortKey(pubkey string) string { return pubkey[:min(8, len(pubkey))] }

// Info logs an info message with structured fields
func Info(msg string, args ...any) {
	Logger.Info(msg, args...)
}

// Error logs an error message with structured fields
func Error(msg string, args ...any) {
	Logger.Error(msg, args...)
}

// Warn logs a warning message with structured fields
func Warn(msg string, args ...any) {
	Logger.Warn(msg, args...)
}

// Debug logs a debug message with structured fields
func Debug(msg string, args ...any) {
	Logger.Debug(msg, args...)
}

// WithContext returns a logger with context values
func WithContext(ctx context.Context) *slog.Logger {
	return Logger.With()
}

// WithFields returns a logger with additional fields
func WithFields(args ...any) *slog.Logger {
	return Logger.With(args...)
}
