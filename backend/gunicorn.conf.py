"""Production web server settings, read automatically by gunicorn."""
from gunicorn.glogging import Logger

bind = '0.0.0.0:8000'

# Keep ONE process and serve visitors in parallel with threads. The login limits
# (core/limits.py) and the Prometheus numbers live in the memory of the process:
# with several processes each one would count separately.
workers = 1
worker_class = 'gthread'
threads = 16

# Restart the process if it stops responding. A slow upload or email does not count.
timeout = 120

# Longer than Traefik keeps idle connections (90 s), otherwise it could send a
# request over a connection that was just closed here.
keepalive = 95

worker_tmp_dir = '/dev/shm'

# A command channel for administrators that is not used here
control_socket_disable = True

# Log the path without the part after "?", which can hold private search words
accesslog = '-'
access_log_format = '%(t)s %({x-forwarded-for}i)s "%(m)s %(U)s" %(s)s %(b)sB %(M)sms'


class QuietLogger(Logger):
    """Leaves out the health checks, which come every few seconds."""

    def access(self, resp, req, environ, request_time):
        if environ.get('PATH_INFO') != '/healthz':
            super().access(resp, req, environ, request_time)


logger_class = QuietLogger
