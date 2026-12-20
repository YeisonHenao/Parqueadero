import { ParkingSquare } from "lucide-react";
import { LoginForm } from "@/components/LoginForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function LoginPage() {
  const showDemo = process.env.NODE_ENV !== "production";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-teal-50 via-slate-50 to-slate-100 px-4 py-10 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md">
            <ParkingSquare className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            ParqueoBarrio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Control rápido de placas, cobros y caja para tu parqueadero
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
          <LoginForm showDemoCredentials={showDemo} />
        </div>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Hecho para parqueaderos de barrio en Colombia · Hora local America/Bogota
        </p>
      </div>
    </main>
  );
}
