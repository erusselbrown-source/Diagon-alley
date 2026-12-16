"""Fork-lane townhouse variant (see _terrace.py)."""
from street._terrace import house


def build():
    house('terrace-a', 5.0, [(3.2, 0, 'brick'), (2.8, 0.35, 'timber'), (2.6, 0.3, 'timber')], 'tint:brick:#f0b090', 'tint:plaster:#fff0d8', 'paint-emerald', -1.2, roof='gable', pitch=55)
