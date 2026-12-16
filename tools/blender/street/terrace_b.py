"""Fork-lane townhouse variant (see _terrace.py)."""
from street._terrace import house


def build():
    house('terrace-b', 6.0, [(3.3, 0, 'brick'), (2.9, 0, 'brick'), (2.8, 0, 'brick'), (2.5, 0, 'brick')], 'brick', 'tint:plaster:#ffe8c0', 'paint-indigo', 1.5, roof='eaves', pitch=48, dormers=2)
