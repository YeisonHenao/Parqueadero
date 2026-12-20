"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, LogIn } from "lucide-react";

interface LoginFormProps {
  showDemoCredentials?: boolean;
}

export function LoginForm({ showDemoCredentials = false }: LoginFormProps) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error ?? "No fue posible iniciar sesión");
        setLoading(false);
        return;
      }

      router.replace(data?.redirectTo ?? "/app");
      router.refresh();
    } catch {
      setError("Error de conexión. Intenta nuevamente.");
      setLoading(false);
    }
  }

  function fillDemo(email: string, pass: string) {
    setIdentifier(email);
    setPassword(pass);
    setError(null);
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="identifier"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Correo o celular
          </label>
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="dueno@la14.co"
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Ingresando...
            </>
          ) : (
            <>
              <LogIn className="h-5 w-5" />
              Iniciar sesión
            </>
          )}
        </button>
      </form>

      {showDemoCredentials && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
          <p className="mb-2 font-semibold text-slate-700 dark:text-slate-200">
            Cuentas demo (solo desarrollo):
          </p>
          <div className="grid gap-1.5">
            <button
              type="button"
              onClick={() => fillDemo("dueno@la14.co", "Dueno123!")}
              className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left ring-1 ring-slate-200 hover:bg-teal-50 hover:ring-teal-300 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-teal-500/15 dark:hover:ring-teal-500/40"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">Dueño</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                dueno@la14.co
              </span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("cajero@la14.co", "Cajero123!")}
              className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left ring-1 ring-slate-200 hover:bg-teal-50 hover:ring-teal-300 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-teal-500/15 dark:hover:ring-teal-500/40"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">Operador</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                cajero@la14.co
              </span>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("admin@parqueadero.co", "Admin123!")}
              className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left ring-1 ring-slate-200 hover:bg-teal-50 hover:ring-teal-300 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-teal-500/15 dark:hover:ring-teal-500/40"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">Super-Admin</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                admin@parqueadero.co
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
