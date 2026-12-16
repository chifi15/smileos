// ─── Auth ─────────────────────────────────────────────────────────────────────

export type UserRole = "clinic_owner" | "admin" | "dentist" | "receptionist" | "assistant";

export interface AuthUser {
  id: string;
  clinic_id: string;
  clinic_slug: string;
  email: string;
  full_name: string;
  role: UserRole;
  must_change_password: boolean;
}

// ─── Rewards ──────────────────────────────────────────────────────────────────

export type RewardsLevel = "starter" | "bronze" | "silver" | "gold" | "diamond";

export const REWARDS_LEVEL_LABELS: Record<RewardsLevel, string> = {
  starter: "Starter",
  bronze: "Bronce",
  silver: "Plata",
  gold: "Oro",
  diamond: "Diamante",
};

export const REWARDS_LEVEL_COLORS: Record<RewardsLevel, string> = {
  starter: "bg-slate-100 text-slate-600 dark:bg-gray-700 dark:text-gray-300",
  bronze: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  silver: "bg-gray-100 text-gray-600 dark:bg-gray-600 dark:text-gray-100",
  gold: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  diamond: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
};

// ─── Patients ─────────────────────────────────────────────────────────────────

export interface Patient {
  id: string;
  clinic_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  date_of_birth: string | null;
  gender: "M" | "F" | "other" | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  rewards_level: RewardsLevel | null;
  created_at: string;
}

// ─── Appointments ─────────────────────────────────────────────────────────────

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export type AppointmentType =
  | "primera_consulta"
  | "control"
  | "limpieza"
  | "extraccion"
  | "endodoncia"
  | "ortodoncia"
  | "protesis"
  | "cirugia"
  | "emergencia"
  | "otro";

export const APPOINTMENT_TYPE_LABELS: Record<AppointmentType, string> = {
  primera_consulta: "Primera Consulta",
  control: "Control",
  limpieza: "Limpieza",
  extraccion: "Extracción",
  endodoncia: "Endodoncia",
  ortodoncia: "Ortodoncia",
  protesis: "Prótesis",
  cirugia: "Cirugía",
  emergencia: "Emergencia",
  otro: "Otro",
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: "Programada",
  confirmed: "Confirmada",
  in_progress: "En progreso",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

export const APPOINTMENT_STATUS_COLORS: Record<AppointmentStatus, string> = {
  scheduled: "bg-slate-100 text-slate-600",
  confirmed: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-600",
  no_show: "bg-rose-100 text-rose-600",
};

export interface Appointment {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_rewards_level: RewardsLevel | null;
  dentist_id: string;
  dentist_name: string;
  scheduled_at: string;
  duration_minutes: number;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardStats {
  today: {
    total: number;
    scheduled: number;
    confirmed: number;
    in_progress: number;
    completed: number;
    no_show: number;
    cancelled: number;
  };
  last_7_days: {
    completed_appointments: number;
    new_patients: number;
  };
  patients: {
    total_active: number;
    new_this_month: number;
  };
  treatment_plans: {
    active: number;
    on_hold: number;
    completed: number;
    abandoned: number;
  };
  smile_rewards: {
    by_level: Record<RewardsLevel, number>;
    total_points_in_circulation: number;
  };
  monthly: {
    total_citas_mes: number;
    pacientes_unicos_mes: number;
    pacientes_regresaron_mes: number;
    pacientes_nuevos_mes: number;
    pacientes_varias_veces_mes: number;
  };
}

// ─── Patients (detail + list) ─────────────────────────────────────────────────

export interface PatientListItem {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  patient_number: number | null;
  rewards_level: RewardsLevel | null;
  rewards_points: number | null;
  first_visit_date: string | null;
  created_at: string;
}

export interface PatientDetail {
  id: string;
  clinic_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  date_of_birth: string | null;
  gender: "M" | "F" | "other" | null;
  id_number: string | null;
  occupation: string | null;
  phone: string | null;
  phone_secondary: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  blood_type: string | null;
  allergies: string | null;
  medical_conditions: string | null;
  current_medications: string | null;
  chief_complaint: string | null;
  referred_by_patient_id: string | null;
  referred_by_name: string | null;
  is_active: boolean;
  patient_number: number | null;
  first_visit_date: string | null;
  notes: string | null;
  rewards: {
    level: RewardsLevel;
    total_points: number;
    benefits_suspended: boolean;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface PatientFormValues {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: "" | "M" | "F" | "other";
  id_number: string;
  occupation: string;
  phone: string;
  phone_secondary: string;
  email: string;
  address: string;
  city: string;
  country: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  blood_type: string;
  allergies: string;
  medical_conditions: string;
  current_medications: string;
  chief_complaint: string;
  notes: string;
}

export const EMPTY_PATIENT_FORM: PatientFormValues = {
  first_name: "",
  last_name: "",
  date_of_birth: "",
  gender: "",
  id_number: "",
  occupation: "",
  phone: "",
  phone_secondary: "",
  email: "",
  address: "",
  city: "",
  country: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  blood_type: "",
  allergies: "",
  medical_conditions: "",
  current_medications: "",
  chief_complaint: "",
  notes: "",
};

export const GENDER_LABELS: Record<string, string> = {
  M: "Masculino",
  F: "Femenino",
};

// ─── Treatments ───────────────────────────────────────────────────────────────

export type TreatmentPlanStatus = "active" | "on_hold" | "completed" | "abandoned";
export type TreatmentItemStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type TreatmentItemPriority = "normal" | "urgent";

export interface TreatmentItem {
  id: string;
  procedure_id: string;
  procedure_name: string | null;
  original_procedure_name?: string | null;
  procedure_code: string | null;
  status: TreatmentItemStatus;
  priority: TreatmentItemPriority;
  tooth_fdi: string | null;
  notes: string | null;
  quoted_price: number | null;
  sort_order: number;
  completed_at: string | null;
  completed_in_appointment_id: string | null;
  created_at: string;
}

export interface TreatmentPlan {
  id: string;
  patient_id: string;
  created_by: { id: string; full_name: string } | null;
  title: string;
  diagnosis: string | null;
  status: TreatmentPlanStatus;
  notes: string | null;
  abandoned_reason: string | null;
  completed_at: string | null;
  abandoned_at: string | null;
  sort_order?: number;
  created_at: string;
  updated_at: string;
  items: TreatmentItem[];
}

export interface TreatmentPayment {
  id: string;
  treatment_plan_id: string;
  amount: number;
  payment_date: string;
  notes: string | null;
  created_by: { id: string; full_name: string } | null;
  created_at: string;
}

export interface Procedure {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  default_duration_minutes: number | null;
  default_price: number | null;
  operational_cost: number | null;
  sort_order: number;
  category: string | null;
  is_active: boolean;
  is_system: boolean;
}

export const PLAN_STATUS_LABELS: Record<TreatmentPlanStatus, string> = {
  active: "Activo",
  on_hold: "En espera",
  completed: "Completado",
  abandoned: "Abandonado",
};

export const PLAN_STATUS_COLORS: Record<TreatmentPlanStatus, string> = {
  active: "bg-blue-100 text-blue-700",
  on_hold: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  abandoned: "bg-slate-100 text-slate-500",
};

export const ITEM_STATUS_LABELS: Record<TreatmentItemStatus, string> = {
  pending: "Pendiente",
  in_progress: "En progreso",
  completed: "Completado",
  cancelled: "Cancelado",
};

export const ITEM_STATUS_COLORS: Record<TreatmentItemStatus, string> = {
  pending: "bg-slate-100 text-slate-600",
  in_progress: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-500",
};

// ─── Rewards ──────────────────────────────────────────────────────────────────

export interface RewardsAccount {
  id: string;
  patient_id: string;
  level: RewardsLevel;
  total_points: number;
  benefits_suspended: boolean;
  last_visit_date: string | null;
  level_updated_at: string | null;
  progress: {
    current_level: RewardsLevel;
    next_level: RewardsLevel | null;
    points_in_level: number;
    points_needed: number | null;
    progress_pct: number;
  };
}

export interface RewardsTransaction {
  id: string;
  transaction_type: string;
  points: number;
  balance_after: number;
  description: string | null;
  appointment_id: string | null;
  created_at: string;
}

export interface RewardsPointEntry {
  key: string;
  label: string;
  points: number;
  is_system: boolean;
  trigger: "auto" | "manual";
}

export interface RewardsLevelEntry {
  level: RewardsLevel;
  label: string;
  threshold: number;
  is_editable: boolean;
  discount_pct: number;
  perks: string[];
}

export interface RewardsConfig {
  points_table: RewardsPointEntry[];
  level_thresholds: RewardsLevelEntry[];
}

// ─── Shared ───────────────────────────────────────────────────────────────────

export interface PaginatedMeta {
  total: number;
  page: number;
  per_page: number;
  pages: number;
}

// ─── Appointments (full detail) ───────────────────────────────────────────────

export interface AppointmentFull {
  id: string;
  clinic_id: string;
  patient_id: string;
  source?: "online" | "manual";
  match_method?: "telefono" | "nombre" | "manual" | null;
  match_confidence?: number | null;
  patient_name: string;
  guest_phone: string | null;
  contact_phone?: string | null;
  patient_gender?: string | null;
  patient_birth_date?: string | null;
  patient_rewards_level: RewardsLevel | null;
  dentist_id: string;
  dentist_name: string;
  scheduled_at: string;
  end_at: string;
  duration_minutes: number;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  confirmed_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  gcal_color_id: string | null;
  created_at: string;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export interface ClinicUser {
  id: string;
  clinic_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string | null;
  gcal_color_id: string | null;
}

// ─── Photos ───────────────────────────────────────────────────────────────────

export type PhotoType =
  | "smile"
  | "lateral_right"
  | "lateral_left"
  | "occlusal_upper"
  | "occlusal_lower"
  | "hemi_sd"
  | "hemi_si"
  | "hemi_ii"
  | "hemi_id";

export const PHOTO_TYPE_LABELS: Record<PhotoType, string> = {
  smile: "Sonrisa",
  lateral_right: "Lateral derecha",
  lateral_left: "Lateral izquierda",
  occlusal_upper: "Oclusal superior",
  occlusal_lower: "Oclusal inferior",
  hemi_sd: "Hemiarcada sup. derecha",
  hemi_si: "Hemiarcada sup. izquierda",
  hemi_ii: "Hemiarcada inf. izquierda",
  hemi_id: "Hemiarcada inf. derecha",
};

export interface PatientPhoto {
  id: string;
  patient_id: string;
  pdf_edit?: Record<string, unknown> | null;
  photo_type: PhotoType | string; // categorías antiguas pueden aparecer como «sin clasificar»
  caption: string | null;
  appointment_id: string | null;
  taken_at: string | null;
  created_at: string;
  sort_order: number;
}

// ─── Clinic Settings ──────────────────────────────────────────────────────────

export interface AppointmentTypeConfig {
  value: string;
  label: string;
  duration_minutes: number;
}

export interface ClinicSettings {
  id: string;
  display_name: string;
  legal_name: string | null;
  phone: string | null;
  email: string | null;
  address_line1: string | null;
  currency_code: string;
  default_appointment_duration_minutes: number;
  usd_exchange_rate: number;
  ical_url: string | null;
  calendar_last_synced_at: string | null;
  updated_at: string | null;
  booking_appointment_types: AppointmentTypeConfig[];
}

// ─── Schedule ─────────────────────────────────────────────────────────────────

export interface ScheduleItem {
  id: string;
  scheduled_at: string;
  scheduled_at_local: string;
  duration_minutes: number;
  appointment_type: AppointmentType | null;
  status: AppointmentStatus;
  patient: { id: string | null; full_name: string; phone: string | null };
  dentist: { id: string | null; full_name: string };
  reason: string | null;
}

// ─── Treatment Quote ──────────────────────────────────────────────────────────

export interface QuoteItem {
  id: string;
  toothNumber: number | null;
  procedureId: string;
  procedureName: string;
  price: number;
}

// ─── Odontogram ───────────────────────────────────────────────────────────────

export type ToothCondition =
  | "sano"
  | "caries"
  | "endodoncia"
  | "corona"
  | "extraccion_indicada"
  | "extraido"
  | "implante"
  | "fractura"
  | "necrosis_pulpar"
  | "desgaste"
  | "amalgama"
  | "resina"
  | "material_temporal";

export const ICDAS_LABELS: Record<number, string> = {
  0: "0 · Sano",
  1: "1 · Primer cambio visual en esmalte",
  2: "2 · Cambio visual claro en esmalte",
  3: "3 · Ruptura localizada de esmalte",
  4: "4 · Sombra oscura de dentina",
  5: "5 · Cavidad con dentina visible",
  6: "6 · Cavidad extensa",
};

export const TOOTH_CONDITION_LABELS: Record<ToothCondition, string> = {
  sano: "Sano",
  caries: "Caries",
  endodoncia: "Endodoncia",
  corona: "Corona",
  extraccion_indicada: "Extracción indicada",
  extraido: "Extraído",
  implante: "Implante",
  fractura: "Fractura",
  necrosis_pulpar: "Necrosis Pulpar",
  desgaste: "Desgaste",
  amalgama: "Amalgama",
  resina: "Resina",
  material_temporal: "Material Temporal",
};

export const TOOTH_CONDITION_COLORS: Record<ToothCondition, { bg: string; border: string; text: string; symbol: string }> = {
  sano:                { bg: "bg-white",       border: "border-slate-400",  text: "text-slate-500",  symbol: "·"  },
  caries:              { bg: "bg-red-100",     border: "border-red-500",    text: "text-red-700",    symbol: "●"  },
  endodoncia:          { bg: "bg-purple-100",  border: "border-purple-600", text: "text-purple-700", symbol: "⊕"  },
  corona:              { bg: "bg-yellow-100",  border: "border-yellow-500", text: "text-yellow-800", symbol: "♛"  },
  extraccion_indicada: { bg: "bg-orange-100",  border: "border-orange-500", text: "text-orange-700", symbol: "↓"  },
  extraido:            { bg: "bg-slate-100",   border: "border-slate-400",  text: "text-slate-500",  symbol: "✕"  },
  implante:            { bg: "bg-green-100",   border: "border-green-600",  text: "text-green-700",  symbol: "⌇"  },
  fractura:            { bg: "bg-rose-100",    border: "border-rose-600",   text: "text-rose-800",   symbol: "⚡" },
  necrosis_pulpar:     { bg: "bg-gray-900",    border: "border-gray-900",   text: "text-white",      symbol: "✦"  },
  desgaste:            { bg: "bg-amber-50",    border: "border-amber-700",  text: "text-amber-800",  symbol: "▽"  },
  amalgama:            { bg: "bg-slate-200",   border: "border-slate-500",  text: "text-slate-800",  symbol: "▣"  },
  resina:              { bg: "bg-cyan-50",     border: "border-cyan-600",   text: "text-cyan-800",   symbol: "◎"  },
  material_temporal:   { bg: "bg-orange-50",   border: "border-orange-400", text: "text-orange-700", symbol: "⊗"  },
};

export interface OdontogramTooth {
  id: string;
  tooth_number: number;
  condition: ToothCondition;
  notes: string | null;
  icdas?: number | null;
  /** Diagnósticos adicionales en la misma pieza (el principal es `condition`) */
  extra_conditions?: ToothCondition[];
  updated_at: string | null;
  updated_by: { id: string; full_name: string } | null;
}

export interface OdontogramSnapshot {
  id: string;
  created_at: string;
  snapshot_notes: string | null;
  teeth_data: Record<string, { condition: ToothCondition; notes: string | null; extra_conditions?: ToothCondition[] }>;
  created_by: { id: string; full_name: string } | null;
}

// ─── Procedure (with operational_cost) ───────────────────────────────────────

export interface ProcedureFull {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  default_duration_minutes: number | null;
  default_price: number | null;
  operational_cost: number | null;
  category: string | null;
  is_active: boolean;
  is_system: boolean;
}

// ─── Finances ─────────────────────────────────────────────────────────────────

export type FinanceType = "ingreso" | "egreso";

export type IncomeCategory = "pago_tratamiento" | "otro_ingreso";
export type ExpenseCategory =
  | "laboratorio"
  | "insumos"
  | "renta"
  | "servicios"
  | "salario"
  | "otro_egreso";
export type FinanceCategory = IncomeCategory | ExpenseCategory;

export const INCOME_CATEGORY_LABELS: Record<IncomeCategory, string> = {
  pago_tratamiento: "Pago de tratamiento",
  otro_ingreso: "Otro ingreso",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  laboratorio: "Laboratorio dental",
  insumos: "Insumos y materiales",
  renta: "Renta",
  servicios: "Servicios (agua/luz/internet)",
  salario: "Salario / Honorarios",
  otro_egreso: "Otro egreso",
};

export const ALL_CATEGORY_LABELS: Record<FinanceCategory, string> = {
  ...INCOME_CATEGORY_LABELS,
  ...EXPENSE_CATEGORY_LABELS,
};

export interface FinanceTransaction {
  id: string;
  type: FinanceType;
  category: FinanceCategory;
  description: string;
  amount_cordobas: number;
  original_amount: number | null;
  original_currency: string | null;
  exchange_rate_used: number | null;
  patient: { id: string; full_name: string } | null;
  procedure: { id: string; name: string } | null;
  cost_treatment_id: string | null;
  cost_treatment: { id: string; name: string } | null;
  procedure_quantity: number;
  scale_fees_by_quantity?: boolean;
  fee_multiplier?: number | null;
  cost_appointment_id: string | null;
  deducted_materials: { productId: string; qty: number; altGroup?: string | null }[] | null;
  extra_procedures: { cost_treatment_id?: string; procedure_id?: string; appointment_id: string }[] | null;
  operational_cost_snapshot: number | null;
  doctor: { id: string; full_name: string } | null;
  invoice_number: string | null;
  transaction_date: string;
  notes: string | null;
  receipt_url: string | null;
  created_by: { id: string; full_name: string } | null;
  created_at: string;
}

export interface FinanceSummary {
  ingresos_brutos: number;
  egresos: number;
  egresos_cubiertos?: number;
  costos_operativos: number;
  ganancia_clinica: number;
  ingreso_neto: number;
  ingreso_neto_con_op: number;
  count_ingresos: number;
  count_egresos: number;
}

export interface TransactionCreatePayload {
  type: FinanceType;
  category: FinanceCategory;
  description: string;
  original_amount: number;
  original_currency: "NIO" | "USD";
  exchange_rate?: number;
  patient_id?: string;
  procedure_id?: string;
  cost_treatment_id?: string;
  cost_appointment_id?: string;
  quantity?: number;
  sessions?: number;
  scale_fees_by_quantity?: boolean;
  fee_multiplier?: number;
  operational_cost_override?: number;
  doctor_id?: string | null;
  invoice_number?: string;
  transaction_date: string;
  notes?: string;
  deducted_materials?: { productId: string; qty: number; altGroup?: string | null }[] | null;
  extra_procedures?: { cost_treatment_id?: string; procedure_id?: string; appointment_id: string }[] | null;
}


// ─── Evolución Clínica ────────────────────────────────────────────────────────

export type EvolutionAttendance = "asistio" | "no_asistio";

export interface PatientEvolution {
  id: string;
  patient_id: string;
  date: string;
  note: string;
  attendance: EvolutionAttendance | null;
  created_by: { id: string; full_name: string } | null;
  created_at: string;
  updated_at: string;
}

// ─── Audit Log ────────────────────────────────────────────────────────────────

export interface AuditLogChanges {
  // Costos fijos
  patients_per_month?: { from: number; to: number };
  items_changed?: Array<{ name: string; name_from?: string; amount_from?: number; amount_to?: number }>;
  items_added?: Array<{ name: string; amount: number }>;
  items_removed?: Array<{ name: string; amount: number }>;
  // Catálogo de procedimientos
  procedure_name?: string;
  name_from?: string;
  name_to?: string;
  price_from?: number | null;
  price_to?: number | null;
  operational_cost_from?: number | null;
  operational_cost_to?: number | null;
  // Snapshot de transacción de finanzas
  snapshot?: FinanceTransaction;
  // Qué cambió en una edición de transacción (antes → después)
  diff?: Array<{ label: string; before: string; after: string }>;
  // Cambios de inventario al editar transacción
  inventory_changes?: string[];
}

export interface AuditLog {
  id: string;
  action: string;
  resource_type: string;
  resource_type_label: string;
  resource_id: string | null;
  description: string | null;
  changes: AuditLogChanges | null;
  patient_id: string | null;
  user: { id: string; full_name: string } | null;
  created_at: string;
}

export const AUDIT_RESOURCE_ICONS: Record<string, string> = {
  patient: "👤",
  appointment: "📅",
  treatment_plan: "📋",
  treatment_item: "🦷",
  odontogram: "🦷",
  evolution: "📝",
  finance: "💰",
  reward: "⭐",
  photo: "📷",
  settings: "⚙️",
  user: "👥",
};
