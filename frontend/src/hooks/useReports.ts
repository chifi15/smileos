import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";

export interface MonthTrend {
  month: number;
  mes: string;
  ingresos: number;
  egresos: number;
  costos_op: number;
  utilidad: number;
  utilidad_presupuestada: number;
}

export interface ReportSummary {
  ingresos_brutos: number;
  egresos: number;
  egresos_cubiertos?: number;
  costos_operativos: number;
  ingreso_neto: number;
  utilidad_neta: number;
  margen_pct: number;
  count_ingresos: number;
  count_egresos: number;
}

export interface TopProcedure {
  procedure_id: string;
  procedure_name: string;
  total: number;
  quantity: number;
}

export interface TopProcedureQuoted {
  procedure_id: string;
  procedure_name: string;
  quoted: number;
  total_cotizado: number;
}

export interface TopExpense {
  category: string;
  category_label: string;
  covered?: boolean;
  total: number;
  count: number;
  pct: number;
}

export interface DoctorReport {
  doctor_id: string | null;
  doctor_name: string;
  ingresos: number;
  transacciones: number;
  costos_op: number;
}

export interface TopPatient {
  patient_id: string;
  patient_name: string;
  total: number;
  count: number;
}

export interface IncomeDetailRow {
  id: string;
  date: string;
  patient_name: string | null;
  procedure_name: string | null;
  doctor_name: string | null;
  description: string;
  amount: number;
}

export interface ExpenseDetailRow {
  id: string;
  date: string;
  category: string;
  category_label: string;
  description: string;
  amount: number;
  invoice_number: string | null;
}

export interface OpCostRow {
  procedure_id: string | null;
  procedure_name: string;
  count: number;
  avg_op_cost: number;
  total_op_cost: number;
}

export interface MaterialMonthGroup {
  month: number;
  mes: string;
  total_units: number;
  total_cost: number;
  materials: TopMaterial[];
}

export interface TopMaterial {
  product_id: string;
  name: string;
  category: string;
  unit_price: number;
  total_units: number;
  total_cost: number;
}

const base = "/api/v1/reports/finances";

export function useReportSummary(year: number, month: number) {
  return useQuery({
    queryKey: ["report-summary", year, month],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: ReportSummary }>(
        `${base}/summary?year=${year}&month=${month}`
      );
      return data.data;
    },
  });
}

export function useMonthlyTrend(year: number) {
  return useQuery({
    queryKey: ["report-trend", year],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: MonthTrend[] }>(
        `${base}/monthly-trend?year=${year}`
      );
      return data.data;
    },
  });
}

export function useTopProcedures(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-top-procedures", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: TopProcedure[] }>(
        `${base}/top-procedures?${params}`
      );
      return data.data;
    },
  });
}

export function useTopProceduresQuoted(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-top-quoted", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: TopProcedureQuoted[] }>(
        `${base}/top-procedures-quoted?${params}`
      );
      return data.data;
    },
  });
}

export function useTopExpenses(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-top-expenses", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: TopExpense[] }>(
        `${base}/top-expenses?${params}`
      );
      return data.data;
    },
  });
}

export function useDoctorReport(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-doctors", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: DoctorReport[] }>(
        `${base}/by-doctor?${params}`
      );
      return data.data;
    },
  });
}

export function useTopPatients(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-top-patients", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: TopPatient[] }>(
        `${base}/top-patients?${params}`
      );
      return data.data;
    },
  });
}

export function useMaterialsByMonth(year: number) {
  return useQuery({
    queryKey: ["report-materials-by-month", year],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: MaterialMonthGroup[] }>(
        `${base}/materials-by-month?year=${year}`
      );
      return data.data;
    },
  });
}

export function useIncomeDetail(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-income-detail", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: IncomeDetailRow[] }>(
        `${base}/income-detail?${params}`
      );
      return data.data;
    },
  });
}

export function useExpenseDetail(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-expense-detail", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: ExpenseDetailRow[] }>(
        `${base}/expense-detail?${params}`
      );
      return data.data;
    },
  });
}

export function useOpCostsBreakdown(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-op-costs", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: OpCostRow[] }>(
        `${base}/op-costs-breakdown?${params}`
      );
      return data.data;
    },
  });
}

export interface MaterialInTx {
  name: string;
  units: number;
  unit_price: number;
  total_cost: number;
  is_selected: boolean;
}

export interface MaterialUsageRow {
  transaction_id: string;
  date: string;
  patient_name: string | null;
  patient_id: string | null;
  procedure_name: string | null;
  doctor_name: string | null;
  units_used: number;
  all_materials: MaterialInTx[];
}

export interface MaterialUsageData {
  product_name: string;
  category: string;
  unit_price: number;
  usages: MaterialUsageRow[];
}

export function useMaterialUsage(
  productId: string | null,
  year: number,
  month: number | null,
) {
  return useQuery({
    queryKey: ["report-material-usage", productId, year, month],
    enabled: !!productId,
    queryFn: async () => {
      const params = new URLSearchParams({ product_id: productId!, year: String(year) });
      if (month) params.set("month", String(month));
      const { data } = await apiClient.get<{ data: MaterialUsageData }>(
        `${base}/material-usage?${params}`
      );
      return data.data;
    },
  });
}

export function useTopMaterials(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-top-materials", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: TopMaterial[] }>(
        `${base}/top-materials?${params}`
      );
      return data.data;
    },
  });
}

export type DrilldownKind = "doctor" | "treatment" | "patient" | "expense";

export interface DrilldownMaterial {
  name: string;
  units: number;
  unit_price: number;
  total_cost: number;
}

export interface DrilldownRow {
  id: string;
  date: string;
  patient_id: string | null;
  patient_name: string | null;
  treatment_name: string | null;
  doctor_name: string | null;
  description: string;
  quantity: number;
  amount: number;
  op_cost: number;
  materials: DrilldownMaterial[];
}

export interface Drilldown {
  kind: DrilldownKind;
  rows: DrilldownRow[];
  total_amount: number;
  total_op_cost: number;
  truncated: boolean;
}

export function useDrilldown(
  kind: DrilldownKind | null,
  key: string | null,
  year: number,
  month: number | null,
) {
  return useQuery({
    queryKey: ["report-drilldown", kind, key, year, month],
    enabled: !!kind && !!key,
    queryFn: async () => {
      const params = new URLSearchParams({ kind: kind!, key: key!, year: String(year) });
      if (month) params.set("month", String(month));
      const { data } = await apiClient.get<{ data: Drilldown }>(
        `${base}/drilldown?${params.toString()}`
      );
      return data.data;
    },
  });
}

export interface BudgetRow {
  fixed_cost_id: string;
  name: string;
  budget: number;
  category_id: string | null;
  category_label: string | null;
  category_key?: string | null;
  real: number | null;
  diff: number | null;
}

export interface BudgetVsActual {
  months: number;
  rows: BudgetRow[];
  others: { category_id: string; label: string; real: number }[];
  categories: { id: string; label: string }[];
  total_budget: number;
  total_real_linked: number;
  total_budget_linked: number;
}

export function useBudgetVsActual(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-budget-vs-actual", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: BudgetVsActual }>(`${base}/budget-vs-actual?${params}`);
      return data.data;
    },
  });
}

export function useSetBudgetLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { fixed_cost_id: string; category_id: string | null }) => {
      await apiClient.put(`${base}/budget-link`, v);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["report-budget-vs-actual"] }),
  });
}


export interface DoctorAccountRow {
  doctor_id: string;
  doctor_name: string;
  pct: number | null;
  n_cobros: number;
  cobrado: number;
  corresponde: number | null;
  pagado: number;
  saldo: number | null;
  otros_pagos: number;
  cobros_sin_tratamiento: number;
}

export interface DoctorAccount {
  rows: DoctorAccountRow[];
  doctors: { id: string; name: string }[];
  categories: { id: string; label: string; is_doctor_payment: boolean }[];
  has_payment_categories: boolean;
  cobros_sin_doctor: {
    n: number; total: number;
    items: { id: string; date: string; patient_name: string | null; treatment_name: string | null; amount: number }[];
  };
  pagos_sin_doctor: {
    n: number; total: number;
    items: { id: string; date: string; category: string; description: string; amount: number }[];
  };
}

export function useDoctorAccount(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-doctor-account", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: DoctorAccount }>(`${base}/doctor-account?${params}`);
      return data.data;
    },
  });
}

export function useSetDoctorCommission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { doctor_id: string; pct: number | null }) => {
      await apiClient.put(`${base}/doctor-commission`, v);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["report-doctor-account"] }),
  });
}

export interface Distribution {
  cobrado: number;
  doctores: { doctor_name: string; pct: number | null; monto: number }[];
  doctores_total: number;
  materiales: number;
  laboratorio: number;
  fijos: number;
  reposicion: number;
  mejoras_mensual: number;
  mejoras: number;
  n_meses: number;
  duena: number;
  doctores_sin_pct: string[];
}

export function useDistribution(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-distribution", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: Distribution }>(`${base}/distribution?${params}`);
      return data.data;
    },
  });
}

export function useSetDistributionConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { mejoras_monto: number }) => {
      await apiClient.put(`${base}/distribution-config`, v);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["report-distribution"] }),
  });
}


export interface OnlineBookings {
  total: number;
  completed: number;
  cancelled: number;
  pending: number;
  linked_to_patient: number;
  by_type: { type: string; label: string; count: number }[];
  trend: { month: number; label: string; count: number }[];
}

export function useOnlineBookings(year: number, month: number | null) {
  return useQuery({
    queryKey: ["report-online-bookings", year, month],
    queryFn: async () => {
      const params = month ? `year=${year}&month=${month}` : `year=${year}`;
      const { data } = await apiClient.get<{ data: OnlineBookings }>(`/api/v1/reports/online-bookings?${params}`);
      return data.data;
    },
  });
}
