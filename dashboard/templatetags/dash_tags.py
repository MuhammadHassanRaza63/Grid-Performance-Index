from django import template
from django.urls import NoReverseMatch, reverse

register = template.Library()


@register.simple_tag
def optional_url(name, *args):
    """Like {% url %}, but returns '' when the URL name does not exist (e.g. the Grid / Chat apps are not installed),
    so one missing sibling app can never break a whole dashboard page."""
    try:
        return reverse(name, args=args)
    except NoReverseMatch:
        return ''
