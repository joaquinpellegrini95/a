import type { MetadataRoute } from "next";

/** Permite instalar el sistema como app (en el celular: «Agregar a la pantalla principal»; en la compu: ícono de instalar en Chrome/Edge). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sistema de gestión",
    short_name: "Gestión",
    description: "Ventas, caja, stock, compras, clientes y reportes del comercio.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    lang: "es-AR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
