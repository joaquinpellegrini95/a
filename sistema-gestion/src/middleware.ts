import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: ["/((?!api/auth|api/salud|manifest.webmanifest|icons/|logo.png|_next/static|_next/image|favicon.ico).*)"],
};
