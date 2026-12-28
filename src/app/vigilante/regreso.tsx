/**
 * Antes era el enlace «← Inicio» arriba de las pantallas de la caseta. Se quitó a petición: para volver están la barra
 * inferior y el botón atrás del teléfono. Se deja el componente para no tocar cada pantalla; ya no dibuja nada.
 */
export function Regreso(props: { href?: string; children?: React.ReactNode }) {
  void props;
  return null;
}
