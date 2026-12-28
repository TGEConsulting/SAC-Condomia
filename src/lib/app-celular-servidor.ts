/**
 * ¿La página se abre dentro de la app de Condomia para celular? La app lo agrega a su navegador (movil/capacitor.config.json).
 * Solo cambia qué se muestra; no da ni quita permisos.
 */
export const dentroDeLaApp = (agente: string | null) => !!agente?.includes("CondomiaApp/");

/**
 * Páginas para contratar Condomia. Dentro de la app no se abren: Google Play no permite ofrecer ahí un software de pago si no se cobra
 * por medio de Google (docs/GOOGLE_PLAY.md).
 */
export const esPaginaDeVenta = (ruta: string) => ruta === "/" || ruta === "/plataforma" || ruta === "/prueba" || ruta.startsWith("/administracion-condominios");
