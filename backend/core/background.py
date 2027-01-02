"""
Work that goes on after the visitor already has the answer, such as emails.

The queues live in the memory of the server. During a normal restart or deployment
the server finishes waiting work first (up to 30 seconds). Work is lost only if the
server crashes, so use this for things that may be repeated or missed once.
"""
import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import connections, transaction

logger = logging.getLogger(__name__)

# Separate queues: a broadcast to all donors must not hold up a password reset
_queues = {
    'email': ThreadPoolExecutor(max_workers=2, thread_name_prefix='email'),
    'broadcast': ThreadPoolExecutor(max_workers=1, thread_name_prefix='broadcast'),
    'map': ThreadPoolExecutor(max_workers=1, thread_name_prefix='map'),
}


def run_later(queue, task, *args):
    """Run task(*args) in the background, once the current database change is saved."""
    if settings.RUN_TASKS_IMMEDIATELY:
        _run(task, args)
    else:
        transaction.on_commit(lambda: _queues[queue].submit(_run_in_thread, task, args))


def _run(task, args):
    try:
        task(*args)
    except Exception:
        # Do not log the arguments: they contain addresses and reset links
        logger.exception('Background task %s failed', task.__name__)


def _run_in_thread(task, args):
    try:
        _run(task, args)
    finally:
        connections.close_all()
