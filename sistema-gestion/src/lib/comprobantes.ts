/**
 * Emisión de comprobantes (facturas) — módulo aislado a propósito.
 *
 * HOY: el comprobante se emite por fuera (facturador de ARCA u otro sistema) y acá solo se
 * registra tipo, punto de venta y número ("emisor manual").
 *
 * MÁS ADELANTE (opcional): para facturar desde el sistema se escribe otro emisor que cumpla
 * `EmisorComprobantes` y se elige en `obtenerEmisor()`. Dos caminos posibles:
 *   1. ARCA directo: autenticación con el web service WSAA (certificado digital X.509 del CUIT)
 *      y autorización de comprobantes A, B y C con WSFEv1, que devuelve el CAE. Primero se prueba
 *      en homologación y después en producción.
 *   2. Un proveedor intermediario con API de facturación (se ocupa del certificado y del web service).
 * El certificado y su clave privada NUNCA van en el código ni en el repositorio: van como
 * variables secretas del servidor. Las ventas ya tienen los campos para guardar el resultado
 * (tipo, punto de venta, número, CAE y vencimiento), así que no hay que tocar nada de lo vendido.
 */
import type { TipoComprobante } from "@prisma/client";
import { db } from "@/lib/db";
import { ErrorNegocio } from "@/lib/errores";
import { registrarAuditoria } from "@/lib/auditoria";
import { TIPOS_COMPROBANTE } from "@/lib/comprobantes-tipos";

export { TIPOS_COMPROBANTE };

export interface DatosComprobante {
  tipo: TipoComprobante;
  puntoVenta: string | null;
  numero: string;
  cae?: string | null;
  caeVencimiento?: Date | null;
}

export interface EmisorComprobantes {
  /** "manual": lo emite otro sistema y acá se carga el número. "automatico": lo emite este sistema. */
  readonly modo: "manual" | "automatico";
  /** Deja un comprobante asociado a una venta confirmada. */
  asociar(ventaId: number, datos: DatosComprobante, usuarioId: number): Promise<void>;
}

/** Valida y limpia lo que se escribió a mano. Lanza ErrorNegocio con mensajes para la pantalla. */
export function normalizarComprobanteManual(e: { tipo?: string | null; puntoVenta?: string | null; numero?: string | null }): DatosComprobante | null {
  const tipo = e.tipo?.trim() || null;
  const numero = e.numero?.trim() || null;
  const puntoVenta = e.puntoVenta?.trim() || null;
  if (!tipo && !numero && !puntoVenta) return null;
  if (!tipo || !TIPOS_COMPROBANTE.some((t) => t.valor === tipo)) throw new ErrorNegocio("Elegí el tipo de comprobante.", { tipo: "Elegí un tipo." });
  if (!numero) throw new ErrorNegocio("Falta el número del comprobante.", { numero: "Ingresá el número." });
  if (!/^[0-9A-Za-z-]{1,20}$/.test(numero)) throw new ErrorNegocio("El número del comprobante solo puede tener letras, números y guiones.", { numero: "Número no válido." });
  if (puntoVenta && !/^\d{1,5}$/.test(puntoVenta)) throw new ErrorNegocio("El punto de venta son hasta 5 números.", { puntoVenta: "Punto de venta no válido." });
  return { tipo: tipo as TipoComprobante, puntoVenta, numero };
}

export const emisorManual: EmisorComprobantes = {
  modo: "manual",
  async asociar(ventaId, datos, usuarioId) {
    await db.$transaction(async (tx) => {
      const venta = await tx.venta.findUnique({ where: { id: ventaId } });
      if (!venta) throw new ErrorNegocio("La venta no existe.");
      if (venta.estado !== "CONFIRMADA") throw new ErrorNegocio("No se puede cargar un comprobante en una venta anulada.");
      if (venta.numeroComprobante) throw new ErrorNegocio("Esta venta ya tiene un comprobante cargado. Un comprobante emitido no se modifica.");
      await tx.venta.update({
        where: { id: ventaId },
        data: { tipoComprobante: datos.tipo, puntoVenta: datos.puntoVenta, numeroComprobante: datos.numero, cae: datos.cae ?? null, caeVencimiento: datos.caeVencimiento ?? null },
      });
      await registrarAuditoria({ usuarioId, accion: "comprobante_cargado", entidad: "venta", entidadId: ventaId, nuevo: { tipo: datos.tipo, puntoVenta: datos.puntoVenta, numero: datos.numero } }, tx);
    });
  },
};

/** Único lugar donde se elige cómo se emiten los comprobantes. */
export function obtenerEmisor(): EmisorComprobantes {
  return emisorManual;
}

/** Carga el comprobante emitido por fuera en una venta que se hizo sin él. */
export async function cargarComprobanteManual(a: { ventaId: number; usuarioId: number; tipo?: string | null; puntoVenta?: string | null; numero?: string | null }) {
  const datos = normalizarComprobanteManual(a);
  if (!datos) throw new ErrorNegocio("Completá el tipo y el número del comprobante.");
  await obtenerEmisor().asociar(a.ventaId, datos, a.usuarioId);
}
