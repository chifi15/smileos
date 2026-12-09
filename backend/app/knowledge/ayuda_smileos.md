# Guía de uso de smileos (para el asistente de ayuda)

smileos es un sistema para clínicas dentales. Esta guía describe lo que existe en la aplicación. Si algo no está aquí, no lo inventes.

## Menú lateral
- **Dashboard**: resumen de la clínica. Muestra "Pacientes del mes" (nuevos, regresaron, varias veces) y la "Agenda de hoy".
- **Pacientes**: lista y búsqueda de pacientes. Desde aquí se crea un paciente y se abre su ficha.
- **Agenda**: calendario de citas.
- **Tratamientos**: planes de tratamiento de los pacientes.
- **Fotografías**: fotos clínicas de los pacientes.
- **Segmentación** (planes Pro y Ultra): agrupa pacientes por su actividad, por ejemplo según el estado de sus citas.
- **Finanzas**: ingresos y egresos de la clínica, con recibos.
- **Costos** y **Productos**: costos operativos de los tratamientos y control de productos/inventario.
- **Reportes** (planes Pro y Ultra): reportes financieros.
- **Actividad** (planes Pro y Ultra): registro de quién hizo qué en el sistema, con filtros por tipo (pacientes, citas, finanzas, usuarios, etc.).
- **Soporte**: esta ayuda y el chat con el equipo de smileos.
- **Configuración**: datos de la clínica, usuarios, horarios y plan.
El menú se puede reordenar y ocultar elementos con el modo de edición del menú lateral.

## Ficha del paciente
Al abrir un paciente hay secciones: Evoluciones, Citas, Planes de tratamiento, Fotos, Odontograma e Historial (movimientos de cobros y finanzas del paciente). También se puede editar sus datos con el botón de editar. Si la clínica tiene Smile Rewards activado aparece esa sección.

## Pacientes
- El plan Free permite hasta 50 pacientes activos. Los planes Pro y Ultra no tienen límite.
- Un paciente eliminado se puede reactivar; también existe eliminar permanentemente.

## Agenda
- Estados de una cita: Programada, Confirmada, En progreso, Completada, No asistió.
- Hay un botón para recordar las citas a los pacientes por WhatsApp.
- El menú "Más opciones" tiene: Sincronizar calendario (rápido), Sincronizar calendario (completo), Ver página de reservas y Ver QR de reservas.
- Se puede filtrar por dentista.

## Configuración
- **Plan de suscripción**: muestra los planes Free, Pro ($29/mes) y Ultra ($59/mes). Al elegir Pro o Ultra aparece el botón de PayPal para suscribirse con cobro mensual automático. Para cambiar de plan o cancelar hay que contactar a soporte.
- **Información de la clínica**: nombre y datos de la clínica, moneda (córdoba NIO, dólar USD, lempira HNL o quetzal GTQ) y duración de las citas (15, 20, 30, 45, 60 o 90 minutos).
- **Google Calendar**: conecta el calendario de Google. La sincronización rápida trae los últimos 7 días y los próximos 60. La completa trae el último año y puede tardar.
- **Usuarios**: se crean usuarios con rol Administrador, Dentista, Recepcionista o Asistente. Se pueden editar y restablecer su contraseña.
- **Reserva online — Horario de atención** (planes Pro y Ultra): define el horario en que los pacientes pueden reservar. Existe una página pública de reservas y un código QR para compartirla.
- **Días no disponibles**: feriados o días en que la clínica no atiende.
- **Días libres por doctor**: días en que un dentista concreto no atiende.
- **Tipos de consulta**: los tipos de cita que se pueden elegir (por ejemplo Consulta, Control, Profilaxis, Extracción, Emergencia).

## Finanzas
- Se registran ingresos (cobros a pacientes) y egresos (gastos). Los egresos se agrupan en categorías.
- En "Gestionar categorías de egreso" cada categoría tiene dos casillas:
  - **Ya cubierta**: el egreso se registra con su monto y fecha, pero no se resta de la utilidad porque ya está incluido en los honorarios, costos fijos o materiales de los tratamientos.
  - **Pago a doctor**: los egresos de esa categoría con un doctor marcado cuentan como pago por tratamientos en la "Cuenta del doctor" de Reportes.
- Al registrar un cobro por un tratamiento hay campos de "Sesiones" (el costo operativo se divide entre las sesiones) y un multiplicador para cuántas veces se cuentan honorarios y costos fijos (vacío = igual a la cantidad).

## Reportes (planes Pro y Ultra)
- **Métricas clave del mes**: ticket promedio por paciente, punto de equilibrio y capital en stock. Al hacer clic en cada métrica se explica qué significa y de dónde sale.
- **Tendencia mensual**: Ingresos, Egresos, Costos operativos, Utilidad real y Utilidad presupuestada.
  - Utilidad real = ingresos − todos los egresos − costos operativos.
  - Utilidad presupuestada = ingresos − egresos no cubiertos − costos operativos (los egresos "ya cubiertos" van dentro de los costos operativos).
- Otras tablas: top tratamientos facturados, tratamientos más frecuentes, mayores gastos por categoría (todos, ya cubiertos o no cubiertos), ingresos por doctor, top pacientes por facturación, materiales principales y costos operativos por procedimiento.

## Costos operativos
- La pantalla "Costos" calcula y compara el costo de cada tratamiento dividido por citas.
- Se crea un "Nuevo tratamiento" y se completan horas, materiales y margen. Se puede duplicar, ordenar arrastrando e importar desde un archivo CSV.
- Hay una pantalla "Precios ideales".
- Los costos fijos de la clínica y los honorarios por hora entran en el cálculo.

## Productos e inventario
- "Productos" lista los productos con su estado: OK, Alerta, Agotado o Sin stock.
- Se puede ajustar el stock, ver el historial de lotes, restar un frasco, organizar categorías, importar desde CSV, ver el uso por paciente y los tratamientos vinculados.

## Planes
- Free: hasta 50 pacientes, citas, odontograma, planes de tratamiento, fotos, historial, finanzas, costos e inventario, dashboard, usuarios y exportación de datos.
- Pro ($29/mes): todo lo de Free con pacientes ilimitados, reserva online, reportes financieros, log de actividad y segmentación.
- Ultra ($59/mes): todo lo de Pro y soporte prioritario.
- El pago es una suscripción mensual automática con PayPal. Si un cobro falla, el plan tiene unos días de gracia antes de volver a Free.
