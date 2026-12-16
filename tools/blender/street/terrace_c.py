"""Fork-lane townhouse variant (see _terrace.py)."""
from street._terrace import house


def build():
    house('terrace-c', 4.6, [(3.2, 0, 'render'), (2.8, 0.3, 'render'), (2.6, 0.25, 'timber')], 'tint:plaster:#ffe8c0', 'tint:plaster:#fff0d8', 'paint-oxblood', 1.0, roof='gable', pitch=58)
