package observability

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/testutil"
)

func capture(t *testing.T, level string) *bytes.Buffer {
	t.Helper()
	var b bytes.Buffer
	InitLoggerTo(&b, level)
	t.Cleanup(func() { InitLoggerTo(os.Stdout, "error") })
	return &b
}

func TestTheStandardLogIsMaskedToo(t *testing.T) {
	b := capture(t, "info")
	log.Printf("hello %s", "alice@example.com")
	Info("x", "error", fmt.Errorf("for %s", "bob@example.com"))
	if s := b.String(); strings.Contains(s, "example.com") || strings.Count(s, "<address>") != 2 {
		t.Error(s)
	}
}

func TestLogLevelWorks(t *testing.T) {
	b := capture(t, "warn")
	Info("quiet")
	log.Print("quiet")
	Warn("loud")
	if s := b.String(); strings.Contains(s, "quiet") || !strings.Contains(s, "loud") {
		t.Error(s)
	}
}

func TestRequestLine(t *testing.T) {
	gin.SetMode(gin.TestMode)
	b := capture(t, "info")
	r := gin.New()
	r.TrustedPlatform = "X-Real-IP"
	r.Use(LoggingMiddleware(), RecoveryMiddleware())
	r.GET("/ok/:name", func(c *gin.Context) { c.Status(200) })
	r.GET("/no/:name", func(c *gin.Context) { c.Status(401) })
	r.GET("/crash", func(*gin.Context) { panic("boom") })
	get := func(path string) map[string]any {
		b.Reset()
		q := httptest.NewRequest("GET", path, nil)
		q.Header.Set("X-Real-IP", "198.51.100.77")
		q.Header.Set("Cookie", "auth_token="+"cookie-value-1234567890")
		r.ServeHTTP(httptest.NewRecorder(), q)
		if s := b.String(); strings.Contains(s, "alice") || strings.Contains(s, "198.51.100.77") || strings.Contains(s, "cookie-value") {
			t.Errorf("%s: %s", path, s)
		}
		lines := strings.Split(strings.TrimSpace(b.String()), "\n")
		var m map[string]any
		if err := json.Unmarshal([]byte(lines[len(lines)-1]), &m); err != nil {
			t.Fatal(err)
		}
		return m
	}
	if m := get("/ok/alice?token=alice"); m["route"] != "/ok/:name" || m["client_net"] != nil {
		t.Error(m)
	}
	if m := get("/no/alice"); m["client_net"] != "198.51.100.0/24" {
		t.Error(m)
	}
	if m := get("/alice/unknown"); m["route"] != "unmatched" {
		t.Error(m)
	}
	if m := get("/crash?q=alice"); m["status"] != float64(500) || !strings.Contains(b.String(), "handler crashed") {
		t.Error(b.String())
	}
	if !strings.Contains(b.String(), "logger_test.go") {
		t.Errorf("the crash does not say where: %s", b.String())
	}
}

// Before, every made-up path was a label of its own, on /metrics for good.
func TestMadeUpPathsAddOneSeries(t *testing.T) {
	gin.SetMode(gin.TestMode)
	capture(t, "error")
	r := gin.New()
	r.Use(MetricsMiddleware())
	r.GET("/made/:id", func(c *gin.Context) { c.Status(200) })
	count := func() (int, int) {
		return testutil.CollectAndCount(RequestsTotal), testutil.CollectAndCount(RequestDuration)
	}
	r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/made/first", nil))
	n, d := count()
	for i := range 100 {
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", fmt.Sprintf("/made/%d", i), nil))
	}
	if n2, d2 := count(); n2 != n || d2 != d {
		t.Errorf("100 ids of one route added %d and %d series", n2-n, d2-d)
	}
	for i := range 100 {
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(fmt.Sprintf("M%d", i), fmt.Sprintf("/.env%d", i), nil))
	}
	if n2, d2 := count(); n2 != n+1 || d2 != d+1 {
		t.Errorf("100 made-up paths and methods added %d and %d series, not one", n2-n, d2-d)
	}
}
