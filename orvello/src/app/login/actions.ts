"use server";

import { redirect } from "next/navigation";
import { checkCredentials, createSession, deleteSession, safeNext } from "@/lib/session";

export interface LoginState {
  error?: string;
  email?: string;
}

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!checkCredentials(email, password)) {
    return { error: "Those sign-in details are not correct.", email };
  }
  await createSession(email.trim().toLowerCase());
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
