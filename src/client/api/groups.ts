import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GroupInput } from "../../shared/schemas";
import type { GroupDetail, GroupSummary, InvitePreview, Member, Role } from "../../shared/types";
import { del, get, patch, post } from "./client";

export const groupKeys = {
  all: ["groups"] as const,
  detail: (id: string) => ["group", id] as const,
  members: (id: string) => ["group", id, "members"] as const,
  invite: (code: string) => ["invite", code] as const,
};

export function useGroups() {
  return useQuery({
    queryKey: groupKeys.all,
    queryFn: ({ signal }) => get<{ groups: GroupSummary[] }>("/groups", signal).then((r) => r.groups),
  });
}

export function useGroup(id: string, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: groupKeys.detail(id),
    queryFn: ({ signal }) => get<{ group: GroupDetail }>(`/groups/${id}`, signal).then((r) => r.group),
    enabled: opts.enabled ?? true,
  });
}

export function useMembers(groupId: string) {
  return useQuery({
    queryKey: groupKeys.members(groupId),
    queryFn: ({ signal }) => get<{ members: Member[] }>(`/groups/${groupId}/members`, signal).then((r) => r.members),
  });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GroupInput) => post<{ group: GroupDetail }>("/groups", input).then((r) => r.group),
    onSuccess: (group) => {
      qc.setQueryData(groupKeys.detail(group.id), group);
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useUpdateGroup(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GroupInput) => patch<{ group: GroupDetail }>(`/groups/${groupId}`, input).then((r) => r.group),
    onSuccess: (group) => {
      qc.setQueryData(groupKeys.detail(group.id), group);
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useInvitePreview(code: string) {
  return useQuery({
    queryKey: groupKeys.invite(code),
    queryFn: ({ signal }) => get<InvitePreview>(`/invites/${encodeURIComponent(code)}`, signal),
  });
}

export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => post<{ group: GroupDetail }>(`/invites/${encodeURIComponent(code)}/join`).then((r) => r.group),
    onSuccess: (group) => {
      qc.setQueryData(groupKeys.detail(group.id), group);
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}

export function useRegenerateInvite(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => post<{ inviteCode: string }>(`/groups/${groupId}/invite-code`),
    onSuccess: ({ inviteCode }) => {
      qc.setQueryData<GroupDetail>(groupKeys.detail(groupId), (g) => (g ? { ...g, inviteCode } : g));
    },
  });
}

export function useSetRole(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) => patch(`/groups/${groupId}/members/${userId}`, { role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["group", groupId] });
    },
  });
}

export function useRemoveMember(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => del<{ ok: true; groupDeleted: boolean }>(`/groups/${groupId}/members/${userId}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["group", groupId] });
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });
}
