"""Pure-Python aggregate usage analytics backed by Supabase Postgres."""

import hmac
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone


def _config():
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = (
        os.environ.get("SUPABASE_SECRET_KEY", "").strip()
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )
    password = os.environ.get("ANALYTICS_PASSWORD", "")
    return url, key, password


def ready():
    """Return whether Supabase URL and secret key are configured."""
    url, key, _ = _config()
    return bool(url and key)


def password_configured():
    """Return whether the analytics admin password is set."""
    _, _, password = _config()
    return bool(password)


def verify_password(entered):
    """Constant-time password check against ANALYTICS_PASSWORD."""
    _, _, password = _config()
    if not password:
        return False
    return hmac.compare_digest(entered or "", password)


def _request(method, path, payload=None, row_range=None):
    url, key, _ = _config()
    if not url or not key:
        return None

    data = json.dumps(payload).encode() if payload is not None else None
    headers = {
        "apikey": key,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    if row_range:
        headers["Range"] = row_range

    request = urllib.request.Request(
        f"{url}/rest/v1/{path}",
        data=data,
        method=method,
        headers=headers,
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            body = response.read()
            return json.loads(body) if body else []
    except (urllib.error.URLError, TimeoutError, ValueError):
        return None


def _log_event(event_type, session_id, properties=None):
    _request(
        "POST",
        "analytics_events",
        {
            "event_type": event_type,
            "session_id": session_id,
            "properties": properties or {},
        },
    )


def log_session(session_id):
    """Record a new client session event."""
    _log_event("session", session_id)


def log_job(session_id, files, elapsed_seconds):
    """Record an aggregate date-filler batch job event."""
    languages = Counter()
    methods = Counter()
    errors = Counter()
    successes = 0

    for item in files:
        result = item["result"]
        methods[result.get("detection_method", "Unknown")] += 1
        if result.get("success"):
            successes += 1
            language = "English" if result.get("detected_text") == "Today" else "Indonesian"
            languages[language] += 1
        else:
            message = result.get("message", "")
            reason = (
                "date_label_not_found"
                if message.startswith("Could not find")
                else "processing_error"
            )
            errors[reason] += 1

    _log_event(
        "job",
        session_id,
        {
            "operation": "date_filler",
            "batch_size": len(files),
            "success_count": successes,
            "failure_count": len(files) - successes,
            "job_success": successes == len(files),
            "duration_seconds": round(elapsed_seconds, 3),
            "detection_methods": dict(methods),
            "language_counts": dict(languages),
            "error_counts": dict(errors),
        },
    )


def log_operation(session_id, operation, input_count, elapsed_seconds, success):
    """Record a merge or split job event."""
    _log_event(
        "job",
        session_id,
        {
            "operation": operation,
            "batch_size": input_count,
            "success_count": input_count if success else 0,
            "failure_count": 0 if success else input_count,
            "job_success": success,
            "duration_seconds": round(elapsed_seconds, 3),
            "detection_methods": {},
            "language_counts": {},
            "error_counts": {} if success else {"operation_failed": 1},
        },
    )


def get_last_keepalive():
    """Fetch the latest keep-alive ping row if the table exists."""
    rows = _request(
        "GET",
        "keepalive_pings?select=pinged_at,note&order=pinged_at.desc&limit=1",
    )
    if isinstance(rows, list) and rows:
        return rows[0]
    return None


def _load_events(days):
    params = {
        "select": "event_type,created_at,properties",
        "order": "created_at.desc",
        "limit": "1000",
    }
    if days:
        since = datetime.now(timezone.utc) - timedelta(days=days)
        params["created_at"] = f"gte.{since.isoformat()}"
    query = urllib.parse.urlencode(params)

    events = []
    for offset in range(0, 10000, 1000):
        page = _request(
            "GET",
            f"analytics_events?{query}",
            row_range=f"{offset}-{offset + 999}",
        )
        if page is None:
            return None
        events.extend(page)
        if len(page) < 1000:
            break
    return events


def get_dashboard_summary(days):
    """Load and aggregate analytics events for the admin dashboard."""
    raw_events = _load_events(days)
    if raw_events is None:
        return None

    # Defensively ignore any non-traffic event types so analytics charts stay pure.
    events = [
        event for event in raw_events
        if event.get("event_type") in ("session", "job")
    ]
    sessions = [event for event in events if event["event_type"] == "session"]
    jobs = [event.get("properties") or {} for event in events if event["event_type"] == "job"]

    total_files = sum(job.get("batch_size", 0) for job in jobs)
    successes = sum(job.get("success_count", 0) for job in jobs)
    failures = sum(job.get("failure_count", 0) for job in jobs)
    successful_jobs = sum(bool(job.get("job_success", False)) for job in jobs)
    durations = [job.get("duration_seconds", 0) for job in jobs]
    batches = [job.get("batch_size", 0) for job in jobs]
    operations = Counter(job.get("operation", "date_filler") for job in jobs)

    tool_names = {
        "date_filler": "BAR Date Filler",
        "merge": "Merge",
        "split": "Split",
    }
    tool_stats = {
        operation: {"jobs": 0, "successful": 0, "failed": 0, "seconds": 0.0}
        for operation in tool_names
    }
    for job in jobs:
        operation = job.get("operation", "date_filler")
        if operation not in tool_stats:
            continue
        stats = tool_stats[operation]
        stats["jobs"] += 1
        stats["successful"] += int(bool(job.get("job_success", False)))
        stats["failed"] += int(not job.get("job_success", False))
        stats["seconds"] += job.get("duration_seconds", 0)

    tool_rows = [
        {
            "tool": tool_names[operation],
            "key": operation,
            "jobs": stats["jobs"],
            "successful": stats["successful"],
            "failed": stats["failed"],
            "average_seconds": round(stats["seconds"] / stats["jobs"], 2) if stats["jobs"] else 0,
        }
        for operation, stats in tool_stats.items()
    ]

    daily = {}
    languages = Counter()
    methods = Counter()
    errors = Counter()
    for event in events:
        day = (
            datetime.fromisoformat(event["created_at"].replace("Z", "+00:00"))
            .date()
            .isoformat()
        )
        counts = daily.setdefault(day, {"date": day, "sessions": 0, "jobs": 0})
        if event["event_type"] == "session":
            counts["sessions"] += 1
        elif event["event_type"] == "job":
            counts["jobs"] += 1
            properties = event.get("properties") or {}
            languages.update(properties.get("language_counts", {}))
            methods.update(properties.get("detection_methods", {}))
            errors.update(properties.get("error_counts", {}))

    timeline = [
        {
            "date": day,
            "label": f"{day[:7]}-{int(day[8:])}",
            "sessions": daily[day]["sessions"],
            "jobs": daily[day]["jobs"],
        }
        for day in sorted(daily)
    ]

    return {
        "truncated": len(raw_events) == 10000,
        "metrics": {
            "sessions": len(sessions),
            "jobs": len(jobs),
            "total_files": total_files,
            "successes": successes,
            "failures": failures,
            "successful_jobs": successful_jobs,
            "avg_duration_seconds": round(sum(durations) / len(durations), 1) if durations else None,
            "avg_batch_size": round(sum(batches) / len(batches), 1) if batches else None,
            "largest_batch": max(batches, default=0),
            "slowest_seconds": round(max(durations), 1) if durations else None,
            "operations": {
                "date_filler": operations["date_filler"],
                "merge": operations["merge"],
                "split": operations["split"],
            },
        },
        "tool_rows": tool_rows,
        "timeline": timeline,
        "detection_methods": dict(methods),
        "languages": dict(languages),
        "errors": dict(errors),
        "last_keepalive": get_last_keepalive(),
    }
