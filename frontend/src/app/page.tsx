import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarDays,
  ClipboardList,
  Calculator,
  MessageCircle,
  Boxes,
  BarChart3,
  Check,
  Smile,
  Globe,
  Gift,
} from "lucide-react";
import AuthRedirect from "@/components/landing/AuthRedirect";
import ThemeToggle from "@/components/landing/ThemeToggle";

export const metadata: Metadata = {
  title: "SmileOS — Software para clínicas dentales",
  description:
    "Agenda, expedientes, odontograma, finanzas y costos en un solo sistema hecho por un dentista, para dentistas. Pruébalo gratis.",
  openGraph: {
    title: "SmileOS — Software para clínicas dentales",
    description:
      "Agenda, expedientes, odontograma, finanzas y costos en un solo sistema hecho por un dentista, para dentistas.",
    type: "website",
    locale: "es_NI",
  },
};

const CONTACT_EMAIL = "cristofermunguia1588@gmail.com";

const FEATURES = [
  {
    icon: CalendarDays,
    title: "Agenda conectada a Google Calendar",
    text: "Tus citas aparecen en la agenda de SmileOS y se sincronizan con Google Calendar. Recordatorios para pacientes por WhatsApp con un clic.",
  },
  {
    icon: ClipboardList,
    title: "Expediente, odontograma y tratamientos",
    text: "Historia clínica, odontograma, fotos, evoluciones y planes de tratamiento con presupuesto y abonos, todo en la ficha del paciente.",
  },
  {
    icon: Calculator,
    title: "Costos y precios que sí te dejan ganancia",
    text: "Calcula el costo real de cada procedimiento (materiales, honorarios por hora y costos fijos) y define precios con el margen que tú quieres, incluso con descuentos.",
  },
  {
    icon: BarChart3,
    title: "Finanzas claras de la clínica",
    text: "Registra ingresos y egresos reales, ve la utilidad, los honorarios de cada doctor y cuánto puedes apartar para mejoras.",
  },
  {
    icon: Boxes,
    title: "Inventario de materiales",
    text: "Controla productos y lotes, y recibe avisos cuando algo se está acabando.",
  },
  {
    icon: Globe,
    title: "Reserva en línea",
    text: "Cada clínica tiene su propia página para que los pacientes pidan cita por su cuenta.",
  },
  {
    icon: Gift,
    title: "Programa de fidelidad",
    text: "Smile Rewards: puntos y niveles para premiar a tus pacientes frecuentes.",
  },
  {
    icon: MessageCircle,
    title: "Hecho con dentistas en mente",
    text: "Pensado desde el consultorio: córdobas y dólares, descuentos por varios procedimientos y reportes que un dentista realmente usa.",
  },
];

const STEPS = [
  { n: "1", title: "Crea tu cuenta", text: "Solo nombre de la clínica, tu nombre y correo. Sin tarjeta." },
  { n: "2", title: "Configura en minutos", text: "Horario, procedimientos y precios de tu clínica." },
  { n: "3", title: "Empieza a atender", text: "Registra pacientes, agenda citas y lleva tus números." },
];

function PrimaryButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
    >
      {children}
    </Link>
  );
}

/* Ilustración estilizada de la agenda (no es una captura real). */
function AgendaMock() {
  const rows = [
    { t: "9:00", n: "María López", p: "Profilaxis", c: "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/40 dark:text-blue-200 dark:border-blue-700" },
    { t: "10:00", n: "Carlos Ruiz", p: "Endodoncia", c: "bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-900/40 dark:text-violet-200 dark:border-violet-700" },
    { t: "11:30", n: "Ana Martínez", p: "Resina", c: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700" },
    { t: "14:00", n: "José Pérez", p: "Control", c: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700" },
  ];
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">Agenda de hoy</p>
        <span className="rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">4 citas</span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.t} className="flex items-center gap-3">
            <span className="w-11 text-xs text-slate-400 dark:text-gray-500">{r.t}</span>
            <div className={`flex-1 rounded-lg border px-3 py-2 text-xs${r.c}`}>
              <span className="font-semibold">{r.n}</span> · {r.p}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OdontogramMock() {
  const teeth = Array.from({ length: 16 }, (_, i) => i);
  const marked: Record<number, string> = { 2: "bg-red-400", 5: "bg-blue-400", 9: "bg-emerald-400", 13: "bg-red-400" };
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-xl">
      <p className="mb-3 text-sm font-semibold text-slate-800 dark:text-gray-100">Odontograma</p>
      <div className="grid grid-cols-8 gap-2">
        {teeth.map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <div className={`h-7 w-6 rounded-md border border-slate-300 dark:border-gray-500${marked[i] ?? "bg-slate-50"}`} />
            <span className="text-[9px] text-slate-400 dark:text-gray-500">{i < 8 ? 18 - i : 21 + (i - 8)}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-3 text-[10px] text-slate-500 dark:text-gray-400">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-400" />Caries</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-400" />Restauración</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />Sano tratado</span>
      </div>
    </div>
  );
}

function FinanceMock() {
  const bars = [40, 62, 48, 75, 58, 88];
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-xl">
      <p className="mb-1 text-sm font-semibold text-slate-800 dark:text-gray-100">Finanzas del mes</p>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["Ingresos", "text-emerald-600"],
          ["Egresos", "text-red-500"],
          ["Utilidad", "text-blue-600"],
        ].map(([l, c]) => (
          <div key={l} className="rounded-lg bg-slate-50 dark:bg-gray-800/60 py-2">
            <p className="text-[10px] text-slate-400 dark:text-gray-500">{l}</p>
            <p className={`text-sm font-bold${c}`}>— — —</p>
          </div>
        ))}
      </div>
      <div className="flex h-20 items-end gap-2">
        {bars.map((h, i) => (
          <div key={i} className="flex-1 rounded-t bg-blue-500/80" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-gray-900 dark:text-gray-100">
      <AuthRedirect />

      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-slate-100 dark:border-gray-700 bg-white/90 dark:bg-gray-900/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <span className="text-xl font-bold tracking-tight text-[#1e3a5f] dark:text-white">
            Smile<span className="text-blue-500">OS</span>
          </span>
          <nav className="flex items-center gap-5 text-sm">
            <a href="#funciones" className="hidden text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 sm:block">Funciones</a>
            <a href="#precios" className="hidden text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 sm:block">Precios</a>
            <ThemeToggle />
            <Link href="/login" className="text-slate-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400">Iniciar sesión</Link>
            <Link href="/register" className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">
              Probar gratis
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-gradient-to-b from-blue-50 dark:from-gray-800 to-white dark:to-gray-900">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 dark:bg-blue-900/40 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
              <Smile size={14} /> Hecho por un dentista, para dentistas
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-[#1e3a5f] dark:text-white sm:text-5xl">
              Maneja tu clínica dental sin hojas de cálculo ni libretas
            </h1>
            <p className="mt-5 text-lg text-slate-600 dark:text-gray-300">
              Agenda, expedientes, odontograma, costos y finanzas en un solo lugar. Sabe cuánto cuesta cada
              tratamiento, cuánto ganas de verdad y quién viene mañana.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <PrimaryButton href="/register">Probar gratis</PrimaryButton>
              <a href="#funciones" className="text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline">
                Ver qué incluye →
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-500 dark:text-gray-400">Sin tarjeta de crédito. Hasta 50 pacientes gratis.</p>
          </div>
          <div className="relative">
            <AgendaMock />
            <div className="absolute -bottom-8 -left-6 hidden w-56 sm:block">
              <OdontogramMock />
            </div>
          </div>
        </div>
      </section>

      {/* Funciones */}
      <section id="funciones" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold text-[#1e3a5f] dark:text-white">Todo lo que tu clínica necesita</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-600 dark:text-gray-300">
          Desde el primer paciente del día hasta el cierre del mes.
        </p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 shadow-sm">
              <div className="mb-3 inline-flex rounded-xl bg-blue-50 dark:bg-blue-900/30 p-2.5 text-blue-600 dark:text-blue-400">
                <Icon size={20} />
              </div>
              <h3 className="font-semibold text-slate-800 dark:text-gray-100">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-gray-300">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Vista previa */}
      <section className="bg-slate-50 dark:bg-gray-800/60">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold text-[#1e3a5f] dark:text-white">Tus números, claros</h2>
            <p className="mt-4 text-slate-600 dark:text-gray-300">
              En muchas clínicas nadie sabe con exactitud cuánto deja cada tratamiento. SmileOS junta materiales,
              honorarios por hora y costos fijos para que fijes precios con ganancia real, y te muestra el
              resultado del mes sin que tengas que armar nada a mano.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-slate-700 dark:text-gray-200">
              {[
                "Precio ideal por procedimiento según tu margen",
                "Descuentos que no se comen tu ganancia",
                "Honorarios de cada doctor por horas trabajadas",
                "Egresos reales sin contarlos dos veces",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <FinanceMock />
        </div>
      </section>

      {/* Cómo empezar */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold text-[#1e3a5f] dark:text-white">Empieza en 3 pasos</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-lg font-bold text-white">
                {s.n}
              </div>
              <h3 className="mt-4 font-semibold text-slate-800 dark:text-gray-100">{s.title}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Precios */}
      <section id="precios" className="bg-slate-50 dark:bg-gray-800/60">
        <div className="mx-auto max-w-4xl px-6 py-20">
          <h2 className="text-center text-3xl font-bold text-[#1e3a5f] dark:text-white">Precios simples</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-slate-600 dark:text-gray-300">
            Empieza gratis y pasa a Pro cuando tu clínica lo necesite.
          </p>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-7">
              <h3 className="text-lg font-bold text-slate-800 dark:text-gray-100">Gratis</h3>
              <p className="mt-2 text-4xl font-extrabold text-[#1e3a5f] dark:text-white">$0</p>
              <p className="text-sm text-slate-500 dark:text-gray-400">para siempre</p>
              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-gray-200">
                {["Hasta 50 pacientes activos", "Agenda y expedientes", "Odontograma y planes de tratamiento", "Costos, finanzas e inventario"].map((t) => (
                  <li key={t} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />{t}</li>
                ))}
              </ul>
              <Link href="/register" className="mt-8 block rounded-xl border border-blue-600 dark:border-blue-400 py-3 text-center font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-gray-700">
                Empezar gratis
              </Link>
            </div>
            <div className="relative rounded-2xl border-2 border-blue-600 dark:border-blue-400 bg-white dark:bg-gray-800 p-7 shadow-lg">
              <span className="absolute -top-3 left-7 rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">Recomendado</span>
              <h3 className="text-lg font-bold text-slate-800 dark:text-gray-100">Pro</h3>
              <p className="mt-2 text-4xl font-extrabold text-[#1e3a5f] dark:text-white">$29<span className="text-base font-medium text-slate-500 dark:text-gray-400"> /mes</span></p>
              <p className="text-sm text-slate-500 dark:text-gray-400">pacientes ilimitados</p>
              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-gray-200">
                {["Todo lo del plan Gratis", "Pacientes ilimitados", "Reserva de citas en línea", "Reportes y segmentación de pacientes", "Registro de actividad"].map((t) => (
                  <li key={t} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />{t}</li>
                ))}
              </ul>
              <Link href="/register" className="mt-8 block rounded-xl bg-blue-600 py-3 text-center font-semibold text-white hover:bg-blue-700">
                Probar gratis y pasar a Pro después
              </Link>
            </div>
          </div>
          <p className="mt-8 text-center text-sm text-slate-500 dark:text-gray-400">
            ¿Varios doctores o sedes? Escríbenos a{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-blue-700 dark:text-blue-300 hover:underline">{CONTACT_EMAIL}</a>.
          </p>
        </div>
      </section>

      {/* CTA final */}
      <section className="bg-[#1e3a5f]">
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h2 className="text-3xl font-bold text-white">Prueba SmileOS en tu clínica esta semana</h2>
          <p className="mt-3 text-blue-100">Crea tu cuenta en un minuto. Si tienes dudas, te ayudo a configurarla.</p>
          <Link
            href="/register"
            className="mt-8 inline-flex rounded-xl bg-white px-7 py-3 text-base font-semibold text-[#1e3a5f] hover:bg-blue-50"
          >
            Probar gratis
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-100 bg-white dark:border-gray-700 dark:bg-gray-900">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-sm text-slate-500 dark:text-gray-400 sm:flex-row">
          <span>© {new Date().getFullYear()} SmileOS</span>
          <div className="flex items-center gap-5">
            <a href="https://instagram.com/drcristofhergamboa" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 dark:hover:text-blue-400">
              Instagram
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-blue-600 dark:hover:text-blue-400">Contacto</a>
            <Link href="/terminos" className="hover:text-blue-600 dark:hover:text-blue-400">Términos</Link>
            <Link href="/privacidad" className="hover:text-blue-600 dark:hover:text-blue-400">Privacidad</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
