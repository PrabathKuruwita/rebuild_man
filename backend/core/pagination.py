from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """20 rows per page. A client that needs a whole list can ask for ?page_size=100."""
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100
