from django.http import HttpResponse


def healthz(request):
    """
    Tells Kubernetes and Docker that the server answers. It does not use the
    database on purpose: restarting the backend would not repair the database.
    """
    return HttpResponse('ok', content_type='text/plain')
