import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidad — SmileOS",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-white text-slate-800">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link href="/" className="text-sm text-blue-600 hover:underline">← Volver</Link>

        <h1 className="mt-8 text-3xl font-bold">Política de Privacidad</h1>
        <p className="mt-2 text-sm text-slate-500">Última actualización: 8 de diciembre de 2026</p>

        <Section title="1. Quiénes somos y nuestro papel">
          <p>
            SmileOS es un sistema de gestión para clínicas dentales desarrollado por Cristofher Munguía.
            Operamos el servicio disponible en <strong>smileos-six.vercel.app</strong>. Para consultas
            de privacidad puedes contactarnos en{" "}
            <a href="mailto:cristofermunguia1588@gmail.com" className="text-blue-600 hover:underline">
              cristofermunguia1588@gmail.com
            </a>.
          </p>
          <p>
            Cada clínica es la responsable de los datos de sus pacientes. SmileOS actúa como encargado:
            los trata únicamente para prestar el servicio a esa clínica y siguiendo sus instrucciones.
            Los pacientes que quieran ejercer sus derechos sobre sus datos deben dirigirse a su clínica;
            nosotros apoyamos a la clínica para atender esas solicitudes.
          </p>
        </Section>

        <Section title="2. Datos que tratamos">
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Datos de la clínica:</strong> nombre, dirección, teléfono, horarios de atención,
              configuración del sistema y plan contratado.
            </li>
            <li>
              <strong>Datos de usuarios del sistema:</strong> nombre, correo electrónico y contraseña
              (guardada con cifrado irreversible) del personal autorizado.
            </li>
            <li>
              <strong>Datos de pacientes (incluye datos de salud):</strong> nombre, sexo, fecha de
              nacimiento, teléfonos y contacto de emergencia, historial de citas, evoluciones y registros
              clínicos, odontograma, planes de tratamiento, fotografías clínicas, y movimientos de cobro y
              finanzas asociados. Son datos sensibles y los tratamos con especial cuidado.
            </li>
            <li>
              <strong>Datos de Google Calendar (opcional):</strong> si la clínica conecta su calendario,
              recibimos los eventos de ese calendario (título, fecha, hora, descripción y color) para
              mostrarlos en la agenda y vincularlos con pacientes de la clínica, por ejemplo, usando un
              teléfono escrito en la descripción. Hay dos formas de conexión: (a) la dirección secreta en
              formato iCal, de solo lectura; y (b) la autorización con la cuenta de Google, que además
              permite crear eventos desde SmileOS. En ambos casos guardamos el dato de conexión (dirección
              secreta o token de acceso) para poder sincronizar.
            </li>
            <li>
              <strong>Mensajes de WhatsApp:</strong> si la clínica habilita el asistente, los mensajes que
              un paciente envía al número de la clínica.
            </li>
            <li>
              <strong>Registros técnicos y de actividad:</strong> quién realizó qué acción en el sistema
              (auditoría para la clínica), direcciones IP para limitar intentos de acceso, y reportes de
              errores técnicos.
            </li>
          </ul>
        </Section>

        <Section title="3. Para qué usamos los datos">
          <ul className="list-disc pl-5 space-y-1">
            <li>Proveer, mantener y proteger el servicio de gestión clínica.</li>
            <li>Mostrar y sincronizar la agenda con Google Calendar cuando la clínica lo conecta.</li>
            <li>
              Preparar recordatorios de citas por WhatsApp. El personal de la clínica los envía desde su
              propio WhatsApp; SmileOS solo arma el mensaje y el enlace.
            </li>
            <li>Responder mensajes de pacientes mediante el asistente de WhatsApp, si la clínica lo habilita.</li>
            <li>Generar reportes y estadísticas para uso exclusivo de la clínica.</li>
            <li>Detectar y corregir fallos técnicos, y prevenir abusos y accesos no autorizados.</li>
            <li>No vendemos datos ni los usamos para publicidad. No compartimos datos de pacientes con terceros, salvo los proveedores técnicos indicados abajo.</li>
          </ul>
        </Section>

        <Section title="4. Proveedores que intervienen">
          <p>Para prestar el servicio usamos estos proveedores, que tratan datos por nuestra cuenta:</p>
          <ul className="list-disc pl-5 space-y-1 mt-2">
            <li><strong>Supabase (PostgreSQL):</strong> base de datos donde se guardan los datos de la clínica y sus pacientes.</li>
            <li><strong>Render:</strong> alojamiento del servidor de la aplicación.</li>
            <li><strong>Vercel:</strong> alojamiento de la página web de la aplicación.</li>
            <li>
              <strong>GitHub y Cloudflare R2:</strong> almacenan copias de seguridad de la base de datos.
              Esas copias se guardan <em>cifradas</em> con una clave que solo conoce el operador del servicio.
            </li>
            <li>
              <strong>Sentry:</strong> recibe reportes de errores técnicos. Está configurado para no enviar
              datos de pacientes, cuerpos de peticiones, cookies ni correos.
            </li>
            <li>
              <strong>PayPal:</strong> procesa el pago de los planes de pago. El pago se hace en la
              página de PayPal: SmileOS nunca ve ni guarda el número de tu tarjeta, solo recibe de PayPal la
              confirmación del pago y el identificador de la suscripción.
            </li>
            <li>
              <strong>Google Calendar:</strong> solo si la clínica lo conecta. Su uso está sujeto a la{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                Política de Privacidad de Google
              </a>.
            </li>
            <li>
              <strong>Meta (WhatsApp Cloud API) y Google (Gemini):</strong> solo si la clínica habilita el
              asistente de WhatsApp. El texto de los mensajes entrantes se procesa en esos servicios para
              generar la respuesta. Se recomienda no incluir datos clínicos en esas conversaciones.
            </li>
          </ul>
          <p>
            Estos proveedores operan servidores fuera de Nicaragua, principalmente en Estados Unidos. Al
            usar SmileOS, la clínica entiende que sus datos pueden almacenarse y tratarse allí.
          </p>
        </Section>

        <Section title="5. Uso de la información de Google">
          <p>
            El uso que SmileOS hace de la información recibida de las APIs de Google cumple con la{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline"
            >
              Política de Datos de Usuario de los Servicios de la API de Google
            </a>
            , incluidos los requisitos de Uso Limitado. Usamos los datos del calendario únicamente para
            mostrar la agenda de la clínica, vincular citas con sus pacientes y, si la clínica lo
            autoriza, crear eventos. No los usamos para publicidad, no los vendemos y no permitimos que
            personas los lean, salvo con autorización de la clínica, por seguridad o por obligación legal.
          </p>
        </Section>

        <Section title="6. Seguridad">
          <ul className="list-disc pl-5 space-y-1">
            <li>Toda la comunicación viaja cifrada (HTTPS/TLS).</li>
            <li>Los datos se guardan en servidores con cifrado en reposo del proveedor de base de datos.</li>
            <li>Cada clínica solo accede a sus propios datos; el acceso interno depende del rol de cada usuario y las acciones quedan en un registro de auditoría.</li>
            <li>Las contraseñas se guardan con cifrado irreversible; límite de intentos de acceso y bloqueo temporal ante intentos fallidos.</li>
            <li>Las copias de seguridad diarias se guardan cifradas y se prueba periódicamente que puedan restaurarse.</li>
            <li>
              El dato de conexión con Google Calendar (token o dirección secreta) está protegido por
              estos mismos controles de acceso. La clínica puede revocarlo cuando quiera desde
              Configuración → Google Calendar → Desconectar, o desde su cuenta de Google.
            </li>
          </ul>
          <p>
            Ningún sistema es infalible. Si detectamos un incidente que afecte datos personales,
            avisaremos a las clínicas afectadas lo antes posible.
          </p>
        </Section>

        <Section title="7. Cookies y almacenamiento local">
          <p>
            Usamos una cookie de sesión (necesaria para mantener tu sesión iniciada hasta 7 días) y
            almacenamiento local del navegador para preferencias como el tema claro/oscuro o el texto de
            los recordatorios. No usamos cookies de publicidad ni de seguimiento.
          </p>
        </Section>

        <Section title="8. Conservación y eliminación">
          <p>
            Los datos de la clínica y sus pacientes se conservan mientras la cuenta esté activa. Al
            solicitar la eliminación de la cuenta, los datos se eliminan del sistema en un plazo máximo
            de 30 días. Las copias de seguridad cifradas se conservan hasta 60 días más y luego se
            eliminan de forma automática. Esto es sin perjuicio de obligaciones legales de conservación,
            incluida la de conservar expedientes clínicos, que corresponde a cada clínica.
          </p>
        </Section>

        <Section title="9. Derechos y responsabilidades de la clínica">
          <p>
            Las clínicas pueden acceder, exportar, corregir o pedir la eliminación de sus datos
            escribiendo a{" "}
            <a href="mailto:cristofermunguia1588@gmail.com" className="text-blue-600 hover:underline">
              cristofermunguia1588@gmail.com
            </a>.
          </p>
          <p>
            Cada clínica es responsable de informar a sus pacientes sobre el tratamiento de sus datos,
            de obtener los consentimientos que exija la ley (incluido el de datos de salud y el de
            comunicaciones por WhatsApp) y de cumplir la normativa de protección de datos personales
            aplicable en su país.
          </p>
        </Section>

        <Section title="10. Menores de edad">
          <p>
            SmileOS es una herramienta para clínicas y su personal, no para uso directo de menores. Los
            datos de pacientes menores los registra la clínica, bajo la responsabilidad de esta y con el
            consentimiento de su madre, padre o tutor.
          </p>
        </Section>

        <Section title="11. Cambios a esta política">
          <p>
            Notificaremos cambios significativos por correo electrónico al contacto registrado de la
            clínica con al menos 15 días de anticipación.
          </p>
        </Section>

        <div className="mt-12 pt-6 border-t border-slate-200 text-sm text-slate-400">
          SmileOS · Sistema de Gestión para Clínicas Dentales
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-slate-900 mb-2">{title}</h2>
      <div className="text-slate-600 leading-relaxed space-y-2">{children}</div>
    </section>
  );
}
