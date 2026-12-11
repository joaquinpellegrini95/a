"use client";

import { ingresar } from "./actions";
import { BotonEnviar, Campo, Formulario, Input } from "@/components/ui";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Formulario accion={ingresar} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Mil Cosas Polirubro" width={112} height={112} className="mx-auto mb-2 h-28 w-28 object-contain" />
          <h1 className="text-2xl font-bold text-slate-900">Sistema de gestión</h1>
          <p className="mt-1 text-sm text-slate-600">Ingresá con tu usuario</p>
        </div>
        <Campo etiqueta="Usuario">
          <Input name="usuario" autoComplete="username" autoCapitalize="none" autoFocus required />
        </Campo>
        <Campo etiqueta="Contraseña">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Campo>
        <BotonEnviar className="w-full">Ingresar</BotonEnviar>
      </Formulario>
    </main>
  );
}
