import { useQuery } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";

export interface OnboardingStep {
  key: string;
  title: string;
  description: string;
  done: boolean;
  optional: boolean;
  href: string;
  detail?: string | null;
}

export interface OnboardingStatus {
  steps: OnboardingStep[];
  required_total: number;
  required_done: number;
  all_required_done: boolean;
}

export function useOnboarding() {
  return useQuery<OnboardingStatus>({
    queryKey: ["onboarding"],
    queryFn: async () => (await apiClient.get<{ data: OnboardingStatus }>("/api/v1/onboarding")).data.data,
    staleTime: 60_000,
  });
}
