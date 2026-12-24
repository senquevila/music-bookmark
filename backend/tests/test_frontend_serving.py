from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import make_settings


def test_spa_fallback_and_json_404_for_api(tmp_path):
    (tmp_path / "index.html").write_text("<html>spa</html>")
    (tmp_path / "app.js").write_text("console.log(1)")
    (tmp_path.parent / "secret.txt").write_text("nope")
    with TestClient(create_app(make_settings(), frontend_dir=tmp_path)) as client:
        assert client.get("/bookmarks").text == "<html>spa</html>"
        assert client.get("/app.js").text == "console.log(1)"
        assert client.get("/../secret.txt").text == "<html>spa</html>"  # no path traversal
        missing = client.get("/api/nope")
        assert missing.status_code == 404 and missing.json()["code"] == "not_found"
        assert client.get("/docs").status_code == 200


def test_hashed_assets_are_cached_forever_and_index_always_revalidated(tmp_path):
    (tmp_path / "index.html").write_text("<html>spa</html>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "root-abc123.css").write_text("body{}")
    with TestClient(create_app(make_settings(), frontend_dir=tmp_path)) as client:
        assert "immutable" in client.get("/assets/root-abc123.css").headers["cache-control"]
        assert client.get("/").headers["cache-control"] == "no-cache"
        assert client.get("/bookmarks").headers["cache-control"] == "no-cache"
