"use client";

import { useAuthGuard } from "@/lib/useAuthGuard";
import { useAuth } from "@/lib/AuthContext";
import { inEnglish, useT, type TextKey } from "@/lib/i18n";
import { useNotifications } from "@/lib/NotificationContext";
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, CheckCheck, Trash2, Inbox, ChevronRight, AlertCircle, Eye, EyeOff } from "lucide-react";
import StandardLoader from "@/components/StandardLoader";
import PageHeader from "@/components/PageHeader";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { popupProps } from "@/lib/popup";

function NotificationsContent() {
  const { user } = useAuth();
  const translate = useT();
  // Staff see this page inside the admin console, which stays in English.
  const t = user?.role === "DONOR" ? translate : inEnglish;
  const { authorized, isLoading } = useAuthGuard();
  const { 
    notifications, 
    unreadCount, 
    loading: notificationsLoading, 
    markAsRead, 
    markAllAsRead, 
    deleteNotification, 
    clearAll 
  } = useNotifications();

  const [activeTab, setActiveTab] = useState<"all" | "unread">("all");
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedIdParam = searchParams.get("id");
  const selectedId = selectedIdParam ? parseInt(selectedIdParam, 10) : null;

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText: string;
    isDanger?: boolean;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
    confirmText: "",
  });

  useEscapeKey(confirmModal.isOpen, () =>
    setConfirmModal((prev) => ({ ...prev, isOpen: false })),
  );

  if (isLoading || !authorized) {
    return <StandardLoader />;
  }

  let filteredNotifications = activeTab === "all" 
    ? notifications 
    : notifications.filter(n => !n.is_read);

  if (selectedId !== null) {
    filteredNotifications = notifications.filter(n => n.id === selectedId);
  }

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "PLEDGE_CREATED":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
            <Bell size={18} />
          </div>
        );
      case "PLEDGE_CONFIRMED":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center border border-emerald-100 shrink-0">
            <CheckCheck size={18} />
          </div>
        );
      case "PLEDGE_REMINDER":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center border border-amber-100 shrink-0">
            <Bell size={18} />
          </div>
        );
      case "PLEDGE_CANCELLED":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center border border-rose-100 shrink-0">
            <AlertCircle size={18} />
          </div>
        );
      case "PLEDGE_RECEIVED":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center border border-purple-100 shrink-0">
            <Inbox size={18} />
          </div>
        );
      case "ADMIN_APPROVAL_REQUEST":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center border border-amber-100 shrink-0">
            <Bell size={18} />
          </div>
        );
      case "REGISTRATION_DECISION":
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-teal-50 text-teal-600 rounded-xl flex items-center justify-center border border-teal-100 shrink-0">
            <CheckCheck size={18} />
          </div>
        );
      default:
        return (
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-slate-50 text-slate-600 rounded-xl flex items-center justify-center border border-slate-100 shrink-0">
            <Bell size={18} />
          </div>
        );
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      // Not every browser knows Sinhala dates, so the month comes from our texts.
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(new Date(dateStr))
        .map((part) =>
          part.type === "month" ? t(part.value as TextKey) : part.value,
        )
        .join("");
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      <PageHeader
        title={t("Notifications")}
        subtitle={t("Manage your platform alerts and updates.")}
        actions={
          <>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="btn btn-secondary text-xs"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t("Mark all as read")}</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setConfirmModal({
                    isOpen: true,
                    title: t("Clear All Notifications"),
                    message: t("Are you sure you want to clear all notifications? This will permanently delete all records and cannot be undone."),
                    confirmText: t("Clear All"),
                    isDanger: true,
                  onConfirm: () => clearAll(),
                });
              }}
              className="btn btn-danger text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t("Clear all")}</span>
            </button>
          )}
          </>
        }
      />

      <div className="w-full px-5 sm:px-6 lg:px-8 py-5">
      {selectedId !== null && (
        <div className="mb-4 flex items-center justify-between bg-teal-50 border border-teal-200/70 rounded-xl px-4 py-3 text-xs sm:text-sm text-primary">
          <span>{t("Showing a single notification.")}</span>
          <button
            type="button"
            onClick={() => router.replace("/notifications")}
            className="font-semibold hover:underline cursor-pointer"
          >
            {t("Show all notifications")}
          </button>
        </div>
      )}

      {/* Card Panel */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden mt-6">
          {/* Tabs */}
          <div className="flex border-b border-slate-100 px-3 sm:px-6 bg-slate-50/50">
            <button
              onClick={() => setActiveTab("all")}
              className={`py-3 sm:py-4 px-2 font-bold text-xs sm:text-sm border-b-2 transition-all relative flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === "all"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <span>{t("All Notifications")}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs  font-semibold ${
                activeTab === "all" ? "bg-teal-100 text-teal-700" : "bg-slate-200 text-slate-600"
              }`}>
                {notifications.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("unread")}
              className={`py-3 sm:py-4 px-2 font-bold text-xs sm:text-sm border-b-2 transition-all ml-3 sm:ml-6 relative flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === "unread"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <span>{t("Unread")}</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full text-xs  font-bold">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {/* List Content */}
          <div className="divide-y divide-slate-100">
            {notificationsLoading ? (
              <StandardLoader variant="section" />
            ) : filteredNotifications.length === 0 ? (
              <div className="p-12 sm:p-16 text-center text-slate-400">
                <Inbox size={48} className="mx-auto mb-4 text-slate-300" />
                <p className="text-base font-bold text-slate-900">{t("No notifications here")}</p>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {activeTab === "unread" ? t("You have read all your notifications!") : t("You will receive updates when important things happen.")}
                </p>
              </div>
            ) : (
              filteredNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 sm:p-6 flex items-start gap-3 sm:gap-4 transition-all hover:bg-slate-50/50 group relative ${
                    !n.is_read ? "bg-blue-50/10" : ""
                  }`}
                >
                  {/* Indicator Dot */}
                  {!n.is_read && (
                    <span className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
                  )}

                  {/* Icon */}
                  <div className="shrink-0">
                    {getNotificationIcon(n.notification_type)}
                  </div>

                  {/* Message body */}
                  <div className="flex-1 min-w-0">
                    {/* Header Row: Title on Left, Date + Actions on Right (Perfect Alignment across all devices) */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4">
                      <h3 className={`text-xs sm:text-sm text-slate-900 leading-snug ${!n.is_read ? "font-bold" : "font-semibold"}`}>
                        {n.title}
                      </h3>

                      {/* Right Container: Timestamp and Tablet/Desktop Actions perfectly aligned */}
                      <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
                        <span className="text-xs  text-slate-400 font-medium whitespace-nowrap">
                          {formatDate(n.created_at)}
                        </span>

                        {/* Tablet and Desktop Action Buttons - perfectly aligned & matched dimensions */}
                        <div className="hidden sm:flex items-center gap-1.5 opacity-100 xl:opacity-0 xl:group-hover:opacity-100 focus-within:opacity-100 transition-opacity notification-actions-hover shrink-0">
                          {!n.is_read ? (
                            <button
                              onClick={() => markAsRead(n.id)}
                              title={t("Mark as read")}
                              aria-label={t("Mark as read")}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700 border border-blue-100/80 transition-all cursor-pointer shadow-2xs"
                            >
                              <Eye size={15} />
                            </button>
                          ) : (
                            <div
                              title={t("Already read")}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 bg-slate-100/70 border border-slate-200/60"
                            >
                              <EyeOff size={15} />
                            </div>
                          )}
                          <button
                            onClick={() => {
                              setConfirmModal({
                                isOpen: true,
                                title: t("Delete Notification"),
                                message: t("Are you sure you want to delete this notification? This action cannot be undone."),
                                confirmText: t("Delete"),
                                isDanger: true,
                                onConfirm: () => deleteNotification(n.id),
                              });
                            }}
                            title={t("Delete notification")}
                            aria-label={t("Delete notification")}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-700 border border-rose-100/80 transition-all cursor-pointer shadow-2xs"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 mt-1 sm:mt-1.5 leading-relaxed">{n.message}</p>

                    {/* Bottom controls & Action link row on Mobile */}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div>
                        {n.action_url ? (
                          <button
                            onClick={async () => {
                              if (!n.is_read) await markAsRead(n.id);
                              if (n.action_url) router.push(n.action_url);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
                          >
                            <span>{t("View details")}</span>
                            <ChevronRight size={14} />
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>

                      {/* Mobile action buttons (Always visible on mobile screens < sm, hidden on desktop/tablets) */}
                      <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                        {!n.is_read ? (
                          <button
                            onClick={() => markAsRead(n.id)}
                            title={t("Mark as read")}
                            aria-label={t("Mark as read")}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-blue-600 bg-blue-50/90 active:bg-blue-100 border border-blue-100/80 transition-colors cursor-pointer"
                          >
                            <Eye size={15} />
                          </button>
                        ) : (
                          <div
                            title={t("Already read")}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 bg-slate-100/70 border border-slate-200/60"
                          >
                            <EyeOff size={15} />
                          </div>
                        )}
                        <button
                          onClick={() => {
                            setConfirmModal({
                              isOpen: true,
                              title: t("Delete Notification"),
                              message: t("Are you sure you want to delete this notification? This action cannot be undone."),
                              confirmText: t("Delete"),
                              isDanger: true,
                              onConfirm: () => deleteNotification(n.id),
                            });
                          }}
                          title={t("Delete notification")}
                          aria-label={t("Delete notification")}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 bg-rose-50/90 active:bg-rose-100 border border-rose-100/80 transition-colors cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      {/* Custom Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-[1100] animate-fade-in">
          <div {...popupProps(confirmModal.title)} className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-100 animate-scale-up">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                confirmModal.isDanger ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-blue-600"
              }`}>
                <AlertCircle size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {confirmModal.title}
              </h3>
            </div>
            
            <p className="text-sm text-slate-500 leading-relaxed mb-6">
              {confirmModal.message}
            </p>
            
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                className="btn btn-secondary btn-fit"
              >
                {t("Cancel")}
              </button>
              <button
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal({ ...confirmModal, isOpen: false });
                }}
                className={`btn btn-fit ${confirmModal.isDanger ? "btn-delete" : "btn-primary"}`}
              >
                {confirmModal.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<StandardLoader />}>
      <NotificationsContent />
    </Suspense>
  );
}
