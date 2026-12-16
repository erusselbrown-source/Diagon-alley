"""Fork-lane townhouse variant (see _terrace.py)."""
from street._terrace import house


def build():
    house('terrace-d', 5.5, [(3.2, 0, 'brick'), (2.8, 0.4, 'timber'), (2.7, 0.3, 'render')], 'tint:brick:#ffffff', 'tint:plaster:#fff0d8', 'paint-mustard', -1.4, roof='eaves', pitch=52, dormers=1)
