"""Single-replica demo runtime: Gunicorn + one Celery worker with embedded beat.

This deliberately trades process isolation for Railway Free's three-service limit.
Any child exit shuts down its siblings so the platform can restart the whole app.
"""

import os
import signal
import subprocess
import sys
import threading


def child_commands(port):
    return [
        [
            sys.executable,
            "-m",
            "gunicorn",
            "config.wsgi:application",
            "--bind",
            f"0.0.0.0:{port}",
            "--workers",
            "1",
            "--threads",
            "4",
            "--timeout",
            "30",
            "--access-logfile",
            "-",
        ],
        [
            sys.executable,
            "-m",
            "celery",
            "-A",
            "config",
            "worker",
            "--pool=solo",
            "--concurrency=1",
            "--beat",
            "--schedule=/tmp/webhooklab-celerybeat",
            "--loglevel=warning",
            "--without-gossip",
            "--without-mingle",
            "--without-heartbeat",
        ],
    ]


def stop_processes(processes):
    for process in processes:
        if process.poll() is None:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
    for process in processes:
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait()


def main():
    if os.name != "posix":
        raise RuntimeError("run_cloud.py requires Linux. Use Docker on Windows.")
    port = int(os.getenv("PORT", "8000"))
    os.environ.setdefault("SIMULATOR_BASE_URL", f"http://127.0.0.1:{port}")
    subprocess.run([sys.executable, "manage.py", "migrate", "--noinput"], check=True)
    subprocess.run([sys.executable, "manage.py", "purge_demo_sessions"], check=True)
    stopped = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stopped.set())
    signal.signal(signal.SIGINT, lambda *_: stopped.set())
    processes = []
    try:
        for command in child_commands(port):
            processes.append(subprocess.Popen(command, start_new_session=True))
        print("WebhookLab demo runtime started: API + worker + scheduler.", flush=True)
        while not stopped.wait(0.5):
            if any(process.poll() is not None for process in processes):
                print(
                    "A runtime process exited; restarting the service is required.",
                    flush=True,
                )
                return 1
        return 0
    finally:
        stop_processes(processes)


if __name__ == "__main__":
    raise SystemExit(main())
