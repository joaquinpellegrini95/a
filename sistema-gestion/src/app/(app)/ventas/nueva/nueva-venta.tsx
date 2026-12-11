"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { buscarProductos, cargarCatalogo, confirmarVenta, guardarPresupuesto } from "../actions";
import { buscarClientes, crearClienteRapido } from "../../clientes/actions";
import type { ProductoCatalogo, ProductoVenta } from "@/lib/ventas";
import { D, formatoARS, formatoCantidad, formatoNumero, parsearNumero } from "@/lib/dinero";
import { aCubrir, calcularBase, calcularCobro, type TipoMedio } from "@/lib/venta-calculo";
import { Boton, Insignia } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ItemCarrito {
  productoId: number;
  codigo: string;
  nombre: string;
  unidad: string;
  precio: string;
  stock: string;
  cantidad: string;
  descValor: string; // % de descuento de la línea (solo si los descuentos están habilitados)
}

export interface PropsVenta {
  modo: "venta" | "presupuesto";
  medios: { id: number; nombre: string; tipo: TipoMedio; recargo: string }[];
  config: { permitirDescuentos: boolean; limiteDescuento: string; redondeoEfectivo: string; bloquearSinStock: boolean; diasPresupuesto: number };
  rol: "ADMINISTRADOR" | "ENCARGADO" | "VENDEDOR";
  /** Conversión de un presupuesto: los productos y precios vienen del presupuesto y no se pueden editar. */
  presupuesto?: { id: number; numero: number; clienteNombre: string | null; descuento: string; items: ItemCarrito[] };
}

interface FilaPago {
  medioId: number;
  monto: string;
  entregado: string;
}

const num = (s: string) => parsearNumero(s.trim() === "" ? "0" : s) ?? D(0);
const aTexto = (d: { toFixed: (n: number) => string }) => d.toFixed(2);

const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Misma regla que la búsqueda del servidor: todas las palabras en el nombre o código, o código de barras exacto. */
function buscarEnCatalogo(catalogo: (ProductoCatalogo & { _n: string })[], texto: string): ProductoVenta[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const crudo = texto.trim();
  const out: ProductoVenta[] = [];
  for (const p of catalogo) {
    if (palabras.every((w) => p._n.includes(w) || p.barras.includes(w) || p.barras.includes(crudo))) {
      out.push({ id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, precio: p.precio, stock: p.stock });
      if (out.length >= 10) break;
    }
  }
  return out;
}

function Tecla({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-slate-300 bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">{children}</kbd>;
}

export function NuevaVenta({ modo, medios, config, rol, presupuesto }: PropsVenta) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const fijo = !!presupuesto; // conversión de presupuesto
  const [items, setItems] = useState<ItemCarrito[]>(presupuesto?.items ?? []);
  const [activa, setActiva] = useState(0);
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<ProductoVenta[]>([]);
  const [sel, setSel] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [descGeneral, setDescGeneral] = useState({ tipo: "PORCENTAJE" as "PORCENTAJE" | "MONTO", valor: "" });
  const [cobrando, setCobrando] = useState(false);
  const [filas, setFilas] = useState<FilaPago[]>([]);
  const [comprobante, setComprobante] = useState({ tipo: "", puntoVenta: "", numero: "" });
  const [observaciones, setObservaciones] = useState("");
  const [nombreCliente, setNombreCliente] = useState(presupuesto?.clienteNombre ?? "");
  const [dias, setDias] = useState(String(config.diasPresupuesto));
  const [autoriza, setAutoriza] = useState<{ usuario: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cliente, setClienteSel] = useState<ClienteSel | null>(null);
  const [elegirCliente, setElegirCliente] = useState(false);
  const inputBusqueda = useRef<HTMLInputElement>(null);
  const ultimaBusqueda = useRef(0);
  const [catalogo, setCatalogo] = useState<(ProductoCatalogo & { _n: string })[] | null>(null);

  /* Catálogo en memoria: la búsqueda es instantánea y se renueva sola cada 2 minutos y al volver a la pestaña. */
  useEffect(() => {
    if (fijo) return;
    let vivo = true;
    const cargar = async () => {
      try {
        const c = await cargarCatalogo();
        if (vivo && c.length <= 8000) setCatalogo(c.map((p) => ({ ...p, _n: sinTildes(`${p.nombre} ${p.codigo}`) })));
      } catch {
        /* si falla, se sigue buscando en el servidor */
      }
    };
    cargar();
    const iv = setInterval(cargar, 120_000);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearInterval(iv);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [fijo]);

  /* ------------------------------ búsqueda ------------------------------ */
  useEffect(() => {
    if (fijo) return;
    const texto = q.trim();
    if (!texto) {
      setResultados([]);
      return;
    }
    if (catalogo) {
      setResultados(buscarEnCatalogo(catalogo, texto));
      setSel(0);
      setBuscando(false);
      return;
    }
    const n = ++ultimaBusqueda.current;
    setBuscando(true);
    const t = setTimeout(async () => {
      try {
        const r = await buscarProductos(texto);
        if (n === ultimaBusqueda.current) {
          setResultados(r);
          setSel(0);
        }
      } finally {
        if (n === ultimaBusqueda.current) setBuscando(false);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [q, fijo, catalogo]);

  const agregar = useCallback((p: ProductoVenta) => {
    if (!p.precio) return;
    setItems((prev) => {
      const i = prev.findIndex((x) => x.productoId === p.id);
      if (i >= 0) {
        const copia = [...prev];
        copia[i] = { ...copia[i], cantidad: formatoCantidadEditable(num(copia[i].cantidad).plus(1)) };
        setActiva(i);
        return copia;
      }
      setActiva(prev.length);
      return [...prev, { productoId: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, precio: p.precio!, stock: p.stock, cantidad: "1", descValor: "" }];
    });
    setQ("");
    setResultados([]);
    inputBusqueda.current?.focus();
  }, []);

  /* ------------------------------ cálculo ------------------------------ */
  const base = useMemo(
    () =>
      calcularBase(
        items.map((i) => ({
          cantidad: num(i.cantidad),
          precioUnitario: i.precio,
          descuentoLinea: config.permitirDescuentos && i.descValor ? { tipo: "PORCENTAJE" as const, valor: num(i.descValor) } : null,
        })),
        presupuesto
          ? presupuesto.descuento !== "0" && presupuesto.descuento !== "0.00" ? { tipo: "MONTO", valor: presupuesto.descuento } : null
          : config.permitirDescuentos && descGeneral.valor
            ? { tipo: descGeneral.tipo, valor: num(descGeneral.valor) }
            : null,
      ),
    [items, descGeneral, config.permitirDescuentos, presupuesto],
  );

  const mediosVisibles = useMemo(() => medios.filter((m) => m.tipo !== "CUENTA_CORRIENTE" || cliente), [medios, cliente]);
  const medioPorId = useMemo(() => new Map(medios.map((m) => [m.id, m])), [medios]);

  // Con un solo medio, el monto es siempre el total a cubrir (incluye el redondeo de efectivo si corresponde).
  // Con varios, la última fila es "el resto": se calcula sola para que la suma cierre con el total.
  const filasCalc = useMemo(() => {
    const tipos = filas.map((f) => medioPorId.get(f.medioId)?.tipo).filter((t): t is TipoMedio => !!t);
    const objetivo = aCubrir(base.totalBase, tipos, config.redondeoEfectivo);
    if (filas.length === 1) return [{ ...filas[0], monto: formatoNumero(objetivo) }];
    if (filas.length >= 2) {
      const otros = filas.slice(0, -1).reduce((a, f) => a.plus(num(f.monto)), D(0));
      const resto = objetivo.minus(otros);
      return filas.map((f, i) => (i === filas.length - 1 ? { ...f, monto: resto.gt(0) ? formatoNumero(resto) : "0" } : f));
    }
    return filas;
  }, [filas, base.totalBase, medioPorId, config.redondeoEfectivo]);

  const cobro = useMemo(() => {
    if (!cobrando || filasCalc.length === 0) return null;
    try {
      return {
        ok: true as const,
        r: calcularCobro(
          base.totalBase,
          filasCalc.map((f) => {
            const m = medioPorId.get(f.medioId)!;
            return { medioPagoId: m.id, tipo: m.tipo, recargoPorcentaje: m.recargo, monto: num(f.monto), entregado: m.tipo === "EFECTIVO" && f.entregado.trim() !== "" ? num(f.entregado) : null };
          }),
          config.redondeoEfectivo,
        ),
      };
    } catch (e) {
      return { ok: false as const, mensaje: e instanceof Error ? e.message : "Revisá los pagos." };
    }
  }, [cobrando, filasCalc, base.totalBase, medioPorId, config.redondeoEfectivo]);

  const hayDescuento = base.descuentoGeneral.gt(0) || base.lineas.some((l) => l.descuentoLinea.gt(0));
  const sinStock = (i: ItemCarrito) => D(i.stock).minus(num(i.cantidad)).isNegative();

  /* ------------------------------ acciones ------------------------------ */
  function cambiarCantidad(idx: number, delta: number) {
    setItems((prev) => {
      const copia = [...prev];
      const actual = num(copia[idx].cantidad);
      const paso = copia[idx].unidad === "UNIDAD" ? 1 : 0.5;
      const nueva = actual.plus(delta * paso);
      if (nueva.lte(0)) return copia;
      copia[idx] = { ...copia[idx], cantidad: formatoCantidadEditable(nueva) };
      return copia;
    });
  }

  function abrirCobro() {
    if (items.length === 0 || base.totalBase.lte(0)) return;
    const efectivo = medios.find((m) => m.tipo === "EFECTIVO") ?? medios[0];
    setFilas([{ medioId: efectivo.id, monto: "", entregado: "" }]);
    setError(null);
    setCobrando(true);
  }

  function cancelarTodo() {
    if (fijo) return router.push("/presupuestos");
    if (items.length > 0 && !confirm("¿Cancelar y vaciar la venta?")) return;
    setItems([]);
    setQ("");
    setCobrando(false);
    setError(null);
    setAutoriza(null);
    inputBusqueda.current?.focus();
  }

  function payload() {
    return {
      items: items.map((i) => ({
        productoId: i.productoId,
        cantidad: aTexto(num(i.cantidad)).replace(/\.00$/, ""),
        descuentoLinea: config.permitirDescuentos && i.descValor ? { tipo: "PORCENTAJE", valor: i.descValor.replace(",", ".") } : null,
      })),
      descuentoGeneral: config.permitirDescuentos && descGeneral.valor ? { tipo: descGeneral.tipo, valor: descGeneral.valor.replace(",", ".") } : null,
      autorizacion: autoriza && autoriza.usuario && autoriza.password ? autoriza : null,
    };
  }

  function confirmar() {
    if (!cobro?.ok) return;
    setError(null);
    empezar(async () => {
      const r = await confirmarVenta({
        ...payload(),
        items: fijo ? [] : payload().items,
        pagos: cobro.r.pagos.map((p, i) => ({ medioPagoId: p.medioPagoId, monto: p.base.toFixed(2), entregado: p.tipo === "EFECTIVO" && filasCalc[i].entregado.trim() !== "" ? p.entregado.toFixed(2) : null })),
        comprobante: comprobante.tipo || comprobante.numero ? { tipo: comprobante.tipo || null, puntoVenta: comprobante.puntoVenta || null, numero: comprobante.numero || null } : undefined,
        observaciones: observaciones || null,
        presupuestoId: presupuesto?.id ?? null,
        clienteId: cliente?.id ?? null,
        descuentoGeneral: fijo ? null : payload().descuentoGeneral,
      });
      if (r.ok) {
        const q = new URLSearchParams({ nueva: "1", vuelto: r.datos.vuelto });
        if (r.datos.advertenciasStock.length) q.set("aviso", r.datos.advertenciasStock.map((a) => a.producto).join(", "));
        router.push(`/ventas/${r.datos.ventaId}?${q.toString()}`);
      } else {
        setError(r.mensaje);
        if (r.errores?.autorizacion) setAutoriza((a) => a ?? { usuario: "", password: "" });
      }
    });
  }

  function guardarComoPresupuesto() {
    if (items.length === 0) return;
    setError(null);
    empezar(async () => {
      const r = await guardarPresupuesto({ ...payload(), clienteNombre: nombreCliente || null, observaciones: observaciones || null, diasVigencia: Number(dias) || null });
      if (r.ok) router.push(`/presupuestos/${r.datos.presupuestoId}?nuevo=1`);
      else {
        setError(r.mensaje);
        if (r.errores?.autorizacion) setAutoriza((a) => a ?? { usuario: "", password: "" });
      }
    });
  }

  /* ------------------------------ teclado ------------------------------ */
  const refs = useRef({ abrirCobro, cancelarTodo, cobrando, items, q, confirmar, cobro });
  refs.current = { abrirCobro, cancelarTodo, cobrando, items, q, confirmar, cobro };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const r = refs.current;
      if (e.key === "F2") {
        e.preventDefault();
        inputBusqueda.current?.focus();
        inputBusqueda.current?.select();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (modo === "venta") setElegirCliente(true);
      } else if (e.key === "F8") {
        e.preventDefault();
        if (modo === "venta" && !r.cobrando) r.abrirCobro();
      } else if (e.key === "Escape") {
        if (r.cobrando) setCobrando(false);
        else if (r.q) {
          setQ("");
          setResultados([]);
        } else if (r.items.length > 0) r.cancelarTodo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modo]);

  function teclaBusqueda(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, resultados.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (resultados[sel]) agregar(resultados[sel]);
      else if (!q.trim() && items.length > 0 && modo === "venta") abrirCobro(); // Enter con la búsqueda vacía = cobrar
    } else if ((e.key === "+" || e.key === "-") && q === "" && items.length > 0) {
      e.preventDefault();
      cambiarCantidad(Math.min(activa, items.length - 1), e.key === "+" ? 1 : -1);
    }
  }

  function elegir(c: ClienteSel | null) {
    setClienteSel(c);
    setElegirCliente(false);
    if (!c) setFilas((f) => f.filter((x) => medioPorId.get(x.medioId)?.tipo !== "CUENTA_CORRIENTE"));
    inputBusqueda.current?.focus();
  }
  const necesitaAutorizacion = autoriza !== null;

  /* -------------------------------- vista -------------------------------- */
  return (
    <div className="mx-auto grid max-w-6xl gap-4 pb-28 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        {presupuesto && (
          <p className="rounded-lg bg-marca-50 px-3 py-2 text-sm text-marca-700">
            Convertís el presupuesto <b>N° {String(presupuesto.numero).padStart(8, "0")}</b>. Los productos y precios son los del presupuesto.
          </p>
        )}

        {!fijo && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <input
              ref={inputBusqueda}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={teclaBusqueda}
              autoFocus
              autoComplete="off"
              placeholder="Buscar producto por nombre o código… (F2)"
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-base shadow-sm focus:border-marca-500 focus:outline-none focus:ring-2 focus:ring-marca-500/30"
              aria-label="Buscar producto"
            />
            {q.trim() && (
              <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg" role="listbox">
                {resultados.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">{buscando ? "Buscando…" : "No hay productos con ese nombre."}</li>}
                {resultados.map((p, i) => (
                  <li key={p.id} role="option" aria-selected={i === sel}>
                    <button
                      type="button"
                      disabled={!p.precio}
                      onMouseEnter={() => setSel(i)}
                      onClick={() => agregar(p)}
                      className={cn("flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm", i === sel ? "bg-marca-50" : "", !p.precio && "cursor-not-allowed opacity-50")}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-slate-900">{p.nombre}</span>
                        <span className="block text-xs text-slate-500">{p.codigo} · stock {formatoCantidad(p.stock)}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{p.precio ? formatoARS(p.precio) : "Sin precio"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          {items.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500">Buscá un producto y presioná <Tecla>Enter</Tecla> para agregarlo. Después <Tecla>F8</Tecla> para cobrar.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((it, idx) => {
                const l = base.lineas[idx];
                return (
                  <li key={it.productoId} onClick={() => setActiva(idx)} className={cn("grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-3 sm:grid-cols-[1fr_auto_6rem_auto]", idx === activa && !fijo && "bg-marca-50/50")}>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{it.nombre}</p>
                      <p className="text-xs text-slate-500">
                        {formatoARS(it.precio)} c/u · {it.codigo}
                        {sinStock(it) && <span className="ml-2"><Insignia tono={config.bloquearSinStock ? "rojo" : "amarillo"}>Stock: {formatoCantidad(it.stock)}</Insignia></span>}
                      </p>
                    </div>
                    <div className="flex items-center justify-self-end">
                      {fijo ? (
                        <span className="px-3 text-sm font-semibold">× {formatoCantidad(it.cantidad)}</span>
                      ) : (
                        <>
                          <button type="button" aria-label="Menos" onClick={() => cambiarCantidad(idx, -1)} className="rounded-lg border border-slate-300 p-2 hover:bg-slate-100"><Minus className="h-4 w-4" /></button>
                          <input
                            value={it.cantidad}
                            inputMode="decimal"
                            aria-label={`Cantidad de ${it.nombre}`}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, cantidad: e.target.value } : x)))}
                            className="mx-1 w-16 rounded-lg border border-slate-300 px-2 py-1.5 text-center text-sm"
                          />
                          <button type="button" aria-label="Más" onClick={() => cambiarCantidad(idx, 1)} className="rounded-lg border border-slate-300 p-2 hover:bg-slate-100"><Plus className="h-4 w-4" /></button>
                        </>
                      )}
                    </div>
                    <div className="col-span-1 text-right sm:col-span-1">
                      {config.permitirDescuentos && !fijo && (
                        <input value={it.descValor} inputMode="decimal" placeholder="% desc." aria-label="Descuento %" onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, descValor: e.target.value } : x)))} className="mb-1 w-full rounded border border-slate-300 px-2 py-1 text-right text-xs" />
                      )}
                      <p className="font-semibold">{formatoARS(l.neto.plus(l.descuentoGeneral))}</p>
                    </div>
                    {!fijo && (
                      <button type="button" aria-label={`Quitar ${it.nombre}`} onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="justify-self-end rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {modo === "presupuesto" && (
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
            <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium text-slate-700">Cliente (opcional)</span>
              <input value={nombreCliente} onChange={(e) => setNombreCliente(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
            <label className="text-sm"><span className="mb-1 block font-medium text-slate-700">Vale (días)</span>
              <input value={dias} inputMode="numeric" onChange={(e) => setDias(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
            <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium text-slate-700">Observaciones</span>
              <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          </div>
        )}
      </div>

      {/* Resumen */}
      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">Subtotal</dt><dd>{formatoARS(base.subtotal)}</dd></div>
            {config.permitirDescuentos && !fijo && (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-600">Descuento</dt>
                <dd className="flex items-center gap-1">
                  <input value={descGeneral.valor} inputMode="decimal" aria-label="Descuento general" onChange={(e) => setDescGeneral((d) => ({ ...d, valor: e.target.value }))} className="w-20 rounded border border-slate-300 px-2 py-1 text-right" />
                  <select value={descGeneral.tipo} onChange={(e) => setDescGeneral((d) => ({ ...d, tipo: e.target.value as "PORCENTAJE" | "MONTO" }))} className="rounded border border-slate-300 py-1 text-sm"><option value="PORCENTAJE">%</option><option value="MONTO">$</option></select>
                </dd>
              </div>
            )}
            {hayDescuento && <div className="flex justify-between text-emerald-700"><dt>Descuento aplicado</dt><dd>−{formatoARS(base.descuentoGeneral.plus(base.lineas.reduce((a, l) => a.plus(l.descuentoLinea), D(0))))}</dd></div>}
          </dl>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <p className="text-xs uppercase tracking-wide text-slate-500">Total</p>
            <p className="text-3xl font-bold text-slate-900">{formatoARS(base.totalBase)}</p>
          </div>
        </div>
        {modo === "venta" && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-slate-500">Cliente</p>
              <p className="truncate font-medium">{cliente ? cliente.nombre : "Consumidor final"}</p>
              {cliente && Number(cliente.saldo) > 0 && <p className="text-xs text-red-700">Debe {formatoARS(cliente.saldo)}</p>}
            </div>
            <button type="button" onClick={() => setElegirCliente(true)} className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50">{cliente ? "Cambiar" : "Elegir"} <Tecla>F4</Tecla></button>
          </div>
        )}
        {error && !cobrando && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {necesitaAutorizacion && !cobrando && <Autorizacion valor={autoriza!} onChange={setAutoriza} />}
        <div className="flex flex-col gap-2">
          {modo === "venta" ? (
            <Boton onClick={abrirCobro} disabled={items.length === 0 || base.totalBase.lte(0) || pendiente} className="w-full py-3 text-base">Cobrar <Tecla>F8</Tecla></Boton>
          ) : (
            <Boton onClick={guardarComoPresupuesto} disabled={items.length === 0 || pendiente} className="w-full py-3 text-base">{pendiente ? "Guardando…" : "Guardar presupuesto"}</Boton>
          )}
          <Boton variante="secundario" onClick={cancelarTodo} className="w-full">Cancelar <Tecla>Esc</Tecla></Boton>
        </div>
        <p className="hidden text-xs text-slate-500 lg:block"><Tecla>F2</Tecla> buscar · <Tecla>F4</Tecla> cliente · <Tecla>+</Tecla>/<Tecla>−</Tecla> cantidad (con la búsqueda vacía) · <Tecla>Enter</Tecla> con la búsqueda vacía cobra</p>
      </aside>

      {elegirCliente && <SelectorCliente onElegir={elegir} onCerrar={() => { setElegirCliente(false); inputBusqueda.current?.focus(); }} />}

      {/* Cobro */}
      {cobrando && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Cobrar">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirmar();
            }}
            className="max-h-[95vh] w-full max-w-lg overflow-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">Cobrar</h2>
              <p className="text-2xl font-bold">{formatoARS(cobro?.ok ? cobro.r.total : base.totalBase)}</p>
            </div>

            <div className="mb-3 flex flex-wrap gap-2">
              {mediosVisibles.map((m) => (
                <button key={m.id} type="button" onClick={() => setFilas([{ medioId: m.id, monto: "", entregado: "" }])} className={cn("rounded-lg border px-3 py-1.5 text-sm font-medium", filas.length === 1 && filas[0].medioId === m.id ? "border-marca-600 bg-marca-50 text-marca-700" : "border-slate-300 hover:bg-slate-50")}>
                  {m.nombre}
                  {num(m.recargo).gt(0) && <span className="ml-1 text-xs text-amber-700">+{m.recargo}%</span>}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filasCalc.map((f, i) => {
                const m = medioPorId.get(f.medioId)!;
                const calculado = cobro?.ok ? cobro.r.pagos[i] : null;
                return (
                  <div key={i} className="grid grid-cols-[1fr_7rem] items-end gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_7rem_7rem]">
                    <label className="text-xs text-slate-600">Medio
                      <select value={f.medioId} onChange={(e) => setFilas((p) => p.map((x, k) => (k === i ? { ...x, medioId: Number(e.target.value) } : x)))} className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1.5 text-sm">
                        {mediosVisibles.map((mm) => <option key={mm.id} value={mm.id}>{mm.nombre}</option>)}
                      </select>
                    </label>
                    <label className="text-xs text-slate-600">{filas.length > 1 && i === filas.length - 1 ? "Resto" : "Monto"}
                      <input value={f.monto} readOnly={filas.length === 1 || i === filas.length - 1} inputMode="decimal" onChange={(e) => setFilas((p) => p.map((x, k) => (k === i ? { ...x, monto: e.target.value } : x)))} className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1.5 text-right text-sm read-only:bg-slate-50" />
                    </label>
                    {m.tipo === "EFECTIVO" && (
                      <label className="col-span-2 text-xs text-slate-600 sm:col-span-1">Paga con
                        <input value={f.entregado} autoFocus={i === 0} inputMode="decimal" placeholder="exacto" onChange={(e) => setFilas((p) => p.map((x, k) => (k === i ? { ...x, entregado: e.target.value } : x)))} className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1.5 text-right text-sm" />
                      </label>
                    )}
                    {calculado && calculado.recargo.gt(0) && <p className="col-span-full text-xs text-amber-700">Recargo {m.recargo}%: {formatoARS(calculado.recargo)}</p>}
                    {filas.length > 1 && <button type="button" onClick={() => setFilas((p) => p.filter((_, k) => k !== i))} className="col-span-full justify-self-end text-xs text-red-600 hover:underline">Quitar este pago</button>}
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => setFilas((p) => [...p.map((x) => ({ ...x, monto: "" })), { medioId: medios.find((m) => m.tipo !== "EFECTIVO")?.id ?? medios[0].id, monto: "", entregado: "" }])} className="mt-2 text-sm font-medium text-marca-700 hover:underline">+ Dividir el pago en otro medio</button>

            {cobro?.ok && cobro.r.pagos.some((p) => p.vuelto.gt(0)) && (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-lg font-bold text-emerald-800">Vuelto: {formatoARS(cobro.r.pagos.reduce((a, p) => a.plus(p.vuelto), D(0)))}</p>
            )}
            {cobro?.ok && !cobro.r.redondeo.isZero() && <p className="mt-2 text-xs text-slate-500">Redondeo de efectivo: {formatoARS(cobro.r.redondeo)}</p>}
            {cobro && !cobro.ok && <p className="mt-3 text-sm text-amber-700">{cobro.mensaje}</p>}

            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Comprobante emitido por fuera (opcional)</summary>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <select value={comprobante.tipo} onChange={(e) => setComprobante((c) => ({ ...c, tipo: e.target.value }))} className="rounded border border-slate-300 px-2 py-1.5"><option value="">Tipo…</option><option value="A">Factura A</option><option value="B">Factura B</option><option value="C">Factura C</option><option value="TICKET">Ticket</option></select>
                <input value={comprobante.puntoVenta} onChange={(e) => setComprobante((c) => ({ ...c, puntoVenta: e.target.value }))} placeholder="Pto. venta" className="rounded border border-slate-300 px-2 py-1.5" />
                <input value={comprobante.numero} onChange={(e) => setComprobante((c) => ({ ...c, numero: e.target.value }))} placeholder="Número" className="rounded border border-slate-300 px-2 py-1.5" />
              </div>
            </details>

            {necesitaAutorizacion && <div className="mt-3"><Autorizacion valor={autoriza!} onChange={setAutoriza} /></div>}
            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <div className="mt-4 flex gap-2">
              <Boton type="button" variante="secundario" onClick={() => setCobrando(false)} className="flex-1">Volver <Tecla>Esc</Tecla></Boton>
              <Boton type="submit" disabled={!cobro?.ok || pendiente} className="flex-1 py-3 text-base">{pendiente ? "Confirmando…" : "Confirmar venta"}</Boton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export interface ClienteSel {
  id: number;
  nombre: string;
  saldo: string;
  limite: string | null;
}

function SelectorCliente({ onElegir, onCerrar }: { onElegir: (c: ClienteSel | null) => void; onCerrar: () => void }) {
  const [q, setQ] = useState("");
  const [lista, setLista] = useState<{ id: number; nombre: string; documento: string | null; saldo: string; limite: string | null }[]>([]);
  const [nuevo, setNuevo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, empezar] = useTransition();
  useEffect(() => {
    if (!q.trim()) {
      setLista([]);
      return;
    }
    const t = setTimeout(async () => setLista(await buscarClientes(q)), 150);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCerrar();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Elegir cliente">
      <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <h2 className="mb-3 text-lg font-bold">Cliente</h2>
        {!nuevo ? (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Buscar por nombre o documento…" aria-label="Buscar cliente" className="w-full rounded-lg border border-slate-300 px-3 py-2.5" />
            <ul className="mt-2 divide-y divide-slate-100">
              {lista.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onElegir({ id: c.id, nombre: c.nombre, saldo: c.saldo, limite: c.limite })} className="flex w-full items-center justify-between gap-2 px-2 py-2.5 text-left text-sm hover:bg-slate-50">
                    <span className="truncate font-medium">{c.nombre}</span>
                    {Number(c.saldo) > 0 && <span className="shrink-0 text-xs text-red-700">debe {formatoARS(c.saldo)}</span>}
                  </button>
                </li>
              ))}
              {q.trim() && lista.length === 0 && <li className="px-2 py-3 text-sm text-slate-500">No hay clientes con ese nombre.</li>}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Boton type="button" variante="secundario" onClick={() => onElegir(null)}>Consumidor final</Boton>
              <Boton type="button" variante="secundario" onClick={() => { setNuevo(true); setNombre(q); }}>+ Cliente nuevo</Boton>
              <Boton type="button" variante="fantasma" onClick={onCerrar}>Cerrar</Boton>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus placeholder="Nombre o razón social" aria-label="Nombre del cliente nuevo" className="w-full rounded-lg border border-slate-300 px-3 py-2.5" />
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Teléfono (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2.5" />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="flex gap-2">
              <Boton
                type="button"
                disabled={pendiente}
                onClick={() =>
                  empezar(async () => {
                    const r = await crearClienteRapido(nombre, telefono);
                    if (r.ok) onElegir({ id: r.datos.id, nombre: r.datos.nombre, saldo: "0", limite: null });
                    else setError(r.mensaje);
                  })
                }
              >
                {pendiente ? "Guardando…" : "Crear y elegir"}
              </Boton>
              <Boton type="button" variante="secundario" onClick={() => setNuevo(false)}>Volver</Boton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Autorizacion({ valor, onChange }: { valor: { usuario: string; password: string }; onChange: (v: { usuario: string; password: string }) => void }) {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="mb-2 font-medium text-amber-900">Hace falta la autorización: ingresá el usuario y la contraseña de un encargado o administrador.</p>
      <div className="grid grid-cols-2 gap-2">
        <input value={valor.usuario} onChange={(e) => onChange({ ...valor, usuario: e.target.value })} placeholder="Usuario" autoCapitalize="none" className="rounded border border-slate-300 px-2 py-1.5" />
        <input value={valor.password} onChange={(e) => onChange({ ...valor, password: e.target.value })} placeholder="Contraseña" type="password" className="rounded border border-slate-300 px-2 py-1.5" />
      </div>
    </div>
  );
}

function formatoCantidadEditable(d: { toString: () => string }): string {
  return d.toString().replace(".", ",");
}
