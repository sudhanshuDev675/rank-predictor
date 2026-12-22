"""Regression checks for guest lookups, public caching and batched events."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select

from backend.app.main import create_app
from backend.app.test_studio import database
from backend.app.test_studio.models import AnalyticsEvent


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", f"sqlite:///{tmp_path.as_posix()}/studio.db")
    database.reset_engine_cache()
    with TestClient(create_app()) as test_client:
        yield test_client
    database.reset_engine_cache()


def test_guest_session_does_not_open_database(client, monkeypatch):
    def no_bootstrap(*args):
        pytest.fail("guest session should not initialize the database")

    monkeypatch.setattr(database, "ensure_test_studio_ready", no_bootstrap)
    response = client.get("/api/test-studio/auth/me")
    assert response.status_code == 200 and response.json()["authenticated"] is False
    assert response.headers["cache-control"] == "private, no-store"
    assert "vercel-cdn-cache-control" not in response.headers
    assert client.get("/api/admin/auth/status").headers["cache-control"] == "private, no-store"
    assert database._DEFAULT_ENGINE is None


def test_public_catalog_and_pricing_queries(client):
    exams = client.get("/api/test-studio/exams")
    assert exams.status_code == 200 and len(exams.json()) > 1
    syllabus = client.get("/api/test-studio/exams/jee_main/syllabus")
    assert syllabus.status_code == 200 and syllabus.json()["subjects"]
    queries = []
    engine = database.get_engine()

    def record(conn, cursor, statement, *args):
        queries.append(statement)

    event.listen(engine, "before_cursor_execute", record)
    try:
        pricing = client.get("/api/test-studio/pricing")
    finally:
        event.remove(engine, "before_cursor_execute", record)
    assert len(queries) == 2
    cards = pricing.json()["exam_cards"]
    assert len(cards) == len(exams.json())
    assert all(card["subjects"] for card in cards)
    for response in (exams, syllabus, pricing):
        assert "s-maxage=120" in response.headers["vercel-cdn-cache-control"]
        assert "set-cookie" not in response.headers
    database.reset_engine_cache()
    assert client.get("/api/test-studio/exams").json() == exams.json()


def test_event_batch_preserves_single_event_api_and_validates_all(client):
    url = "/api/test-studio/analytics/event"
    first = {"event_name": "demo_completed", "examination_code": "JEE_MAIN"}
    second = {"event_name": "checkout_initiated"}
    assert client.post(url, json=first).json() == {"recorded": True}
    assert client.post(url + "s", json=[first, second]).json() == {"recorded": True}
    for invalid in ([], [first] * 11, [first, {"event_name": "invalid"}]):
        assert client.post(url + "s", json=invalid).status_code == 422
    with database.get_db_session() as session:
        rows = session.scalars(select(AnalyticsEvent).order_by(AnalyticsEvent.id)).all()
        assert [r.event_name for r in rows] == ["demo_completed", "demo_completed", "checkout_initiated"]
        assert rows[1].examination_code == "jee_main"


def test_catalog_round_trips(client):
    client.get("/api/test-studio/exams").raise_for_status()
    engine = database.get_engine()
    queries = []

    def record(conn, cursor, statement, *args):
        queries.append(statement)

    event.listen(engine, "before_cursor_execute", record)
    try:
        client.get("/api/test-studio/exams").raise_for_status()
        assert len(queries) == 2
        queries.clear()
        client.get("/api/test-studio/exams/jee_main/syllabus").raise_for_status()
        assert len(queries) == 1
    finally:
        event.remove(engine, "before_cursor_execute", record)


def test_example_falls_back_for_new_scores_or_changed_model(monkeypatch, tmp_path):
    import json
    import shutil
    from backend.app import rank_examples, registry
    from backend.app.config import BUNDLED_CONFIGS_DIR, BUNDLED_MODELS_DIR
    from backend.app.schemas import PredictRequest

    model = tmp_path / "jee_main.joblib"
    shutil.copy2(BUNDLED_MODELS_DIR / model.name, model)
    monkeypatch.setattr(rank_examples, "BUNDLED_MODELS_DIR", tmp_path)
    monkeypatch.setattr(registry, "BUNDLED_MODELS_DIR", tmp_path)
    rank_examples.build_examples()
    request = PredictRequest(**json.loads((tmp_path / "examples.json").read_text())["jee_main"]["input"])
    reg = registry.ExamRegistry(configs_dir=BUNDLED_CONFIGS_DIR, models_dir=tmp_path)
    cached = reg.predict("jee_main", request)
    assert not reg._models
    custom = request.model_copy(deep=True)
    custom.subject_scores["physics"] += 1
    assert reg.predict("jee_main", custom)["subject_breakdown"] != cached["subject_breakdown"]
    assert "jee_main" in reg._models
    reg._examples["jee_main"]["model"] = "old"
    reg._examples["jee_main"]["result"]["exam_id"] = "stale"
    assert reg.predict("jee_main", request) == cached


def test_college_snapshot_copy_on_write(monkeypatch, tmp_path):
    import sqlite3
    from backend.app import college_db

    snapshot = tmp_path / "packaged.db"
    runtime = tmp_path / "college_predictor.db"
    with sqlite3.connect(snapshot) as conn:
        conn.execute("CREATE TABLE sample(value INTEGER)")
        conn.execute("INSERT INTO sample VALUES (1)")
    conn.close()
    monkeypatch.setattr(college_db, "_SNAPSHOT", snapshot)
    monkeypatch.setattr(college_db, "DATA_DIR", tmp_path)
    with college_db.get_db_connection(runtime, read_only=True) as conn:
        assert conn.execute("SELECT value FROM sample").fetchone()[0] == 1
    assert not runtime.exists()
    with college_db.get_db_connection(runtime) as conn:
        conn.execute("UPDATE sample SET value=2")
        conn.commit()
    with college_db.get_db_connection(runtime, read_only=True) as conn:
        assert conn.execute("SELECT value FROM sample").fetchone()[0] == 2
    with college_db.get_db_connection(snapshot, read_only=True) as conn:
        assert conn.execute("SELECT value FROM sample").fetchone()[0] == 1
