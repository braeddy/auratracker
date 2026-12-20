import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useRootNavigationState } from "expo-router";
import { useEffect, useRef } from "react";
import { notifKeys } from "@common/notifications";
import { notificationUrl, openPushUrl, syncPush, watchPushToken } from "@/lib/push";

/**
 * Notifiche push native (dalla 0.22.0), montato solo con l'accesso fatto: una volta per apertura registra il
 * telefono, aggiorna la campanella quando arriva una notifica e, toccandola, apre la schermata giusta
 * (anche se l'app era chiusa: `useLastNotificationResponse` restituisce il tocco che l'ha aperta).
 */
export function PushHost({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const navReady = useRootNavigationState()?.key != null;
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    void syncPush();
    return watchPushToken();
  }, [userId]);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => void qc.invalidateQueries({ queryKey: notifKeys.list }));
    return () => sub.remove();
  }, [qc]);

  useEffect(() => {
    if (!navReady || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    void qc.invalidateQueries({ queryKey: notifKeys.list });
    openPushUrl(notificationUrl(response.notification));
    Notifications.clearLastNotificationResponse();
  }, [navReady, response, qc]);

  return null;
}
