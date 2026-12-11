/** Error con mensaje pensado para mostrarle a la persona (reglas de negocio). */
export class ErrorNegocio extends Error {
  constructor(
    mensaje: string,
    public errores?: Record<string, string>,
  ) {
    super(mensaje);
  }
}
