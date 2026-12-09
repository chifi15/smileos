import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";

export type SupportKind = "ayuda" | "peticion" | "problema";

export interface SupportMessage {
  id: string;
  sender: "clinic" | "admin";
  kind: SupportKind | "respuesta";
  body: string;
  author: string | null;
  created_at: string | null;
}

export function useSupportMessages(enabled = true) {
  return useQuery({
    queryKey: ["support-messages"],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: SupportMessage[] }>("/api/v1/support/messages");
      return data.data;
    },
    enabled,
    refetchInterval: 15_000, // así ve tu respuesta sin recargar la página
  });
}

export function useSupportUnread() {
  return useQuery({
    queryKey: ["support-unread"],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: { unread: number } }>("/api/v1/support/unread");
      return data.data.unread;
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function useSendSupportMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { kind: SupportKind; body: string }) => {
      const { data } = await apiClient.post<{ data: SupportMessage }>("/api/v1/support/messages", input);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["support-messages"] }),
  });
}

export function useMarkSupportRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post("/api/v1/support/read");
    },
    onSuccess: () => qc.setQueryData(["support-unread"], 0),
  });
}

export function useClearSupportConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post("/api/v1/support/clear");
    },
    onSuccess: () => {
      qc.setQueryData(["support-messages"], []);
      qc.setQueryData(["support-unread"], 0);
    },
  });
}

export interface AiTurn {
  role: "user" | "assistant";
  content: string;
}

export function useAskAssistant() {
  return useMutation({
    mutationFn: async (messages: AiTurn[]) => {
      const { data } = await apiClient.post<{ data: { answer: string } }>("/api/v1/support/ai", { messages });
      return data.data.answer;
    },
  });
}
