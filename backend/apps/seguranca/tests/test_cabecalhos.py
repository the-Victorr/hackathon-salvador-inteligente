def test_cabecalhos(client):
    r = client.get("/api/saude")
    assert r.status_code == 200 and r.json() == {"ok": True}
    csp = r["Content-Security-Policy"]
    assert csp.startswith("default-src 'self'")
    assert "frame-ancestors 'none'" in csp and "connect-src 'self'" in csp
    assert r["X-Content-Type-Options"] == "nosniff"
    assert r["Referrer-Policy"] == "no-referrer"
    assert r["X-Robots-Tag"] == "noindex, nofollow"
