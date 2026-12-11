import { requerirPermisoPagina } from "@/lib/sesion";
import { PestanasConfiguracion } from "./pestanas";

export default async function LayoutConfiguracion({ children }: { children: React.ReactNode }) {
  await requerirPermisoPagina("gestionarUsuariosYConfiguracion");
  return (
    <>
      <PestanasConfiguracion />
      {children}
    </>
  );
}
