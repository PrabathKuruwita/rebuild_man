"""
Limits on guessing passwords and on sending reset emails.

Counters live in Django's cache. The default cache belongs to one server process,
so gunicorn.conf.py runs one process with many threads. Several processes or
several backend pods would need a shared cache.
"""
import ipaddress

from django.core.cache import cache
from rest_framework.exceptions import Throttled

WINDOW = 15 * 60  # seconds
WRONG_PASSWORDS_PER_ACCOUNT = 5
WRONG_PASSWORDS_PER_ADDRESS = 50
RESET_EMAILS_PER_ACCOUNT = 3
RESET_EMAILS_PER_ADDRESS = 30


def client_ip(request):
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', '0.0.0.0')


def _is_public(address):
    """An internal address means a proxy hides the visitor, so everyone shares it."""
    try:
        return ipaddress.ip_address(address).is_global
    except ValueError:
        return False


def _count(key):
    cache.add(key, 0, WINDOW)
    try:
        return cache.incr(key)
    except ValueError:  # expired between the two calls
        cache.set(key, 1, WINDOW)
        return 1


def _count_or_stop(name, account, request, per_account, per_address, message):
    ip = client_ip(request)
    used = _count(f'{name}:account:{account}:{ip}')
    if used > per_account:
        raise Throttled(detail=message)
    if _is_public(ip) and _count(f'{name}:address:{ip}') > per_address:
        raise Throttled(detail=message)


def count_password_attempt(request, account):
    """
    Call before checking a password, so parallel guesses are counted too.
    Counting per account AND address means a stranger cannot lock out the owner.
    """
    _count_or_stop(
        'password', account, request, WRONG_PASSWORDS_PER_ACCOUNT, WRONG_PASSWORDS_PER_ADDRESS,
        'Too many wrong passwords. Please wait 15 minutes, or reset your password.',
    )


def clear_password_attempts(request, account):
    """Call after a correct password: only wrong ones should count."""
    ip = client_ip(request)
    cache.delete(f'password:account:{account}:{ip}')
    try:
        cache.decr(f'password:address:{ip}')
    except ValueError:
        pass


def count_reset_email(request, email):
    _count_or_stop(
        'reset', email.lower(), request, RESET_EMAILS_PER_ACCOUNT, RESET_EMAILS_PER_ADDRESS,
        'Too many reset requests. Please check your inbox, or try again in 15 minutes.',
    )
