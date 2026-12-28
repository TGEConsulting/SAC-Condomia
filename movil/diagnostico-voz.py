"""TEMPORAL: por cada conversación, cuánto tardó cada lado en conectar y en que llegara su audio, según el servicio de voz."""
import re, sys, json
from datetime import datetime
salas = {}
for l in sys.stdin:
    m = re.match(r"(\S+Z)\t(\w+)\t(\S+)\t(\S+)\t([^\t]+)\t(.*)", l)
    r = m and re.search(r'"room": "(interfon-[^"]+)"', l)
    if not r:
        continue
    q = re.search(r'"participant": "(\w+)"', l)
    salas.setdefault(r[1], []).append((datetime.fromisoformat(m[1].replace("Z", "+00:00")), q[1] if q else "-", m[5], m[6]))
for sala, ls in salas.items():
    t0, partes, raro = ls[0][0], [], False
    for quien in ("caseta", "casa"):
        def cuando(que):
            return next((t for t, q, e, _ in ls if q == quien and e == que), None)
        entra = cuando("starting RTC session")
        if not entra:
            partes.append(f"{quien}: no entró")
            continue
        d = [(cuando(e) - entra).total_seconds() if cuando(e) else None for e in ("participant active", "mediaTrack published")]
        dura = (ls[-1][0] - entra).total_seconds()
        raro |= any((x is None and dura > 6) or (x or 0) > 4 for x in d)
        partes.append(f"{quien} entra {(entra - t0).total_seconds():.1f}, conectada +{d[0]}, su audio +{d[1]}")
    print("SALA", sala[9:17], t0.strftime("%H:%M:%S"), "RARA" if raro else "bien", "; ".join(partes), f"; dura {(ls[-1][0] - t0).total_seconds():.0f}")
    if raro:
        for t, q, e, x in ls:
            if re.search(r"state change|selected|ICE candidate$|candidate pair|active|published|closing|timer|timeout|restart|failed|error|sending offer|answer|leave|starting RTC|resum", e, re.I) and "sent signal" not in e:
                x = re.sub(r'"(room|roomID|participantID|participant|remote|nodeID|connID)": ("[^"]*"|\w+),? ?', "", x)
                print("   ", t.strftime("%H:%M:%S.%f")[:-3], q, e, x[:230])
