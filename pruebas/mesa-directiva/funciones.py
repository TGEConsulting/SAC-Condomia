"""Saca de supabase/migrations la última versión de cada función, para probar con el código real y no con una copia."""
import re, sys
from pathlib import Path

M = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
FUNCIONES = [
    ("reservaciones_reglamento_firmado", "private.validar_reservacion"),
    ("fondos_y_proyectos", "private.reservaciones_cuota"),
    ("reservacion_cuota_sigue_fecha", "private.reservaciones_cuota_fecha"),
    ("reservaciones_recordatorios", "private.reservaciones_avisar"),
    ("reservaciones_recordatorios", "private.recordar_apartados"),
    ("reservacion_palapa_diferencia", "private.reservaciones_diferencia_fondo"),
    ("reservaciones_cancelacion", "public.fechas_reservadas"),
    ("reservaciones_cancelacion", "public.solicitar_cancelacion_reservacion"),
]
for archivo, nombre in FUNCIONES:
    t = (M / f"{archivo}.sql").read_text()
    m = re.search(r"create or replace function " + re.escape(nombre) + r"\(.*?as (\$\w*\$).*?\1[^;]*;", t, re.S | re.I)
    if not m:
        sys.exit(f"No se encontró {nombre} en {archivo}.sql")
    print(m.group(0))
# Este cambio se hizo sobre la función ya creada
print((M / "apartado_vence_7_dias_despues.sql").read_text())
print("""
create trigger reservaciones_cuota_fecha after update of fecha, area on public.reservaciones for each row execute function private.reservaciones_cuota_fecha();
create trigger reservaciones_validar before insert on public.reservaciones for each row execute function private.validar_reservacion();
create trigger reservaciones_cuota after insert or update of estado on public.reservaciones for each row execute function private.reservaciones_cuota();
create trigger reservaciones_avisar after insert or update on public.reservaciones for each row execute function private.reservaciones_avisar();
create trigger reservaciones_diferencia_fondo after update of reembolso_estado on public.reservaciones for each row when (old.reembolso_estado is null and new.reembolso_estado is not null and new.cuota_id is not null and new.area ~* 'palapa') execute function private.reservaciones_diferencia_fondo();
""")
