"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/AuthContext";
import { ApiError, updateCurrentUser } from "@/lib/api";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
} from "@/components/FormPrimitives";
import StandardLoader from "@/components/StandardLoader";
import {
  PasswordInfoButton,
  PasswordGuidelinesPanel,
} from "@/components/PasswordInfoPopover";
import PhoneNumberInput, {
  validatePhoneNumber,
} from "@/components/PhoneNumberInput";
import {
  User,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
  Save,
  Eye,
  EyeOff,
  ArrowLeft,
  ShieldCheck,
  X,
} from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "System Admin",
  ORG_ADMIN: "Organization Admin",
  DONOR: "Donor",
};

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, setUser } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return <StandardLoader />;
  }

  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
  const displayName = fullName || user.username;
  const initials =
    `${user.first_name?.[0] || ""}${user.last_name?.[0] || ""}`
      .trim()
      .toUpperCase() || user.username.slice(0, 2).toUpperCase();
  const roleLabel = ROLE_LABELS[user.role] || user.role;
  const backHref =
    user.role === "ADMIN"
      ? "/admin"
      : user.role === "ORG_ADMIN"
        ? "/org-admin"
        : "/";
  const backLabel =
    user.role === "ADMIN" || user.role === "ORG_ADMIN"
      ? "Back to Dashboard"
      : "Back to Home";

  return (
    <div className="admin-flat min-h-[calc(100vh-4rem)] sm:min-h-[calc(100vh-5rem)] bg-slate-50 flex flex-col font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-3.5">
        <div className="w-full max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-primary border border-teal-200/70 font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
                  {displayName}
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/70">
                  {roleLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Active Session
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                @{user.username} &middot; Manage personal information and account security
              </p>
            </div>
          </div>

          <Link
            href={backHref}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold leading-none transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-6 lg:px-8 py-5 flex flex-col justify-center">
        <ProfileFormContent
          key={user.id || user.email}
          user={user}
          setUser={setUser}
        />
      </div>
    </div>
  );
}

interface ProfileFormContentProps {
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
  setUser: ReturnType<typeof useAuth>["setUser"];
}

function ProfileFormContent({ user, setUser }: ProfileFormContentProps) {
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    email: user.email || "",
    phone_number: user.phone_number || "",
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    new_password2: "",
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordGuidelines, setShowPasswordGuidelines] = useState(false);
  const [profileErrors, setProfileErrors] = useState<{
    email?: string;
    phone_number?: string;
  }>({});
  const [passwordErrors, setPasswordErrors] = useState<{
    current_password?: string;
    new_password?: string;
    new_password2?: string;
  }>({});

  const validateProfileEmail = (val: string): string | undefined => {
    if (!val.trim()) return "Email address is required.";
    if (!isValidEmail(val)) return "Please enter a valid email address.";
    return undefined;
  };

  const validatePasswordField = (
    field: "current_password" | "new_password" | "new_password2",
    val: string,
    form = passwordForm,
  ): string | undefined => {
    if (field === "current_password") {
      return val ? undefined : "Current password is required.";
    }
    if (field === "new_password") {
      if (!val) return "New password is required.";
      if (val !== val.trim()) {
        return "Password cannot start or end with spaces.";
      }
      if (val.length < 8) return "Password must be at least 8 characters.";
      return undefined;
    }
    if (!val) return "Please confirm your new password.";
    if (val !== form.new_password) return "New passwords do not match.";
    return undefined;
  };

  const handlePasswordChange = (
    field: "current_password" | "new_password" | "new_password2",
    value: string,
  ) => {
    setPasswordForm((prev) => ({ ...prev, [field]: value }));
    setPasswordErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const emailErr = validateProfileEmail(profileForm.email);
    const phoneErr = validatePhoneNumber(profileForm.phone_number, {
      required: false,
      label: "Phone number",
    });
    setProfileErrors({ email: emailErr, phone_number: phoneErr });
    if (emailErr || phoneErr) return;

    setSavingProfile(true);
    try {
      const updated = await updateCurrentUser(profileForm);
      setUser(updated);
      setMessage("Profile details updated successfully.");
      setTimeout(() => setMessage(null), 3500);
    } catch (err: unknown) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        setProfileErrors({
          email: err.fieldErrors.email,
          phone_number: err.fieldErrors.phone_number,
        });
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to update profile.",
        );
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const nextErrors = {
      current_password: validatePasswordField(
        "current_password",
        passwordForm.current_password,
      ),
      new_password: validatePasswordField(
        "new_password",
        passwordForm.new_password,
      ),
      new_password2: validatePasswordField(
        "new_password2",
        passwordForm.new_password2,
      ),
    };
    setPasswordErrors(nextErrors);
    if (
      nextErrors.current_password ||
      nextErrors.new_password ||
      nextErrors.new_password2
    ) {
      return;
    }

    setSavingPassword(true);
    try {
      await updateCurrentUser(passwordForm);
      setPasswordForm({
        current_password: "",
        new_password: "",
        new_password2: "",
      });
      setPasswordErrors({});
      setMessage("Password updated successfully.");
      setTimeout(() => setMessage(null), 3500);
    } catch (err: unknown) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        const mappedCurrent =
          err.fieldErrors.current_password || err.fieldErrors.old_password;
        const mappedNew = err.fieldErrors.new_password;
        const mappedConfirm = err.fieldErrors.new_password2;
        if (mappedCurrent || mappedNew || mappedConfirm) {
          setPasswordErrors({
            current_password: mappedCurrent,
            new_password: mappedNew,
            new_password2: mappedConfirm,
          });
          return;
        }
      }
      if (
        err instanceof Error &&
        err.message.toLowerCase().includes("current password")
      ) {
        setPasswordErrors((prev) => ({
          ...prev,
          current_password: "Current password is incorrect.",
        }));
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to change password.",
        );
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div>
      {message && (
        <div className="mb-3.5 px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{message}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss notification"
            className="p-0.5 text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-3.5 px-3.5 py-2 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="p-0.5 text-rose-700 hover:text-rose-900 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Profile Details Card */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary border border-teal-200/70 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  Profile Details
                </h2>
                <p className="text-xs text-slate-500">
                  Update your contact name, email, and phone number
                </p>
              </div>
            </div>
            <span className="hidden sm:inline-flex text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
              @{user.username}
            </span>
          </div>

          <form
            onSubmit={handleProfileSave}
            className="p-5 flex-1 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="first_name"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    First Name
                  </label>
                  <input
                    id="first_name"
                    title="First Name"
                    placeholder="First Name"
                    value={profileForm.first_name}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        first_name: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="last_name"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    Last Name
                  </label>
                  <input
                    id="last_name"
                    title="Last Name"
                    placeholder="Last Name"
                    value={profileForm.last_name}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        last_name: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    title="Email"
                    placeholder="Email Address"
                    type="email"
                    value={profileForm.email}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className="w-full h-9 pl-9 pr-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="phone_number"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Phone Number
                </label>
                <PhoneNumberInput
                  id="phone_number"
                  name="phone_number"
                  size="sm"
                  value={profileForm.phone_number}
                  onChange={(val) => {
                    setProfileForm((p) => ({
                      ...p,
                      phone_number: val,
                    }));
                    if (profileErrors.phone_number) {
                      setProfileErrors((prev) => ({
                        ...prev,
                        phone_number: undefined,
                      }));
                    }
                  }}
                  error={profileErrors.phone_number}
                  errorId="profile-phone-error"
                />
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Changes apply immediately across your account
              </span>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-primary hover:bg-teal-700 text-white rounded-lg text-xs font-semibold leading-none whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900">
                  Security &amp; Password
                </h2>
                <p className="text-xs text-slate-500">
                  Update your password to keep your account protected
                </p>
              </div>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              Protected
            </span>
          </div>

          <form
            noValidate
            onSubmit={handlePasswordSave}
            className="p-5 flex-1 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="current_password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Current Password
                  <RequiredAsterisk />
                </label>
                <div className="relative">
                  <input
                    id="current_password"
                    title="Current Password"
                    autoComplete="current-password"
                    placeholder="Enter current password"
                    type={showCurrentPassword ? "text" : "password"}
                    {...getFieldAriaProps(
                      passwordErrors.current_password,
                      "profile-current-password-error",
                      true,
                    )}
                    value={passwordForm.current_password}
                    onChange={(e) =>
                      handlePasswordChange("current_password", e.target.value)
                    }
                    className={`w-full h-9 pl-3 pr-9 text-xs sm:text-sm rounded-lg border bg-slate-50 text-slate-900 focus:bg-white focus:outline-none transition-colors ${getFieldBorderClass(
                      passwordErrors.current_password,
                      "border-slate-200 focus:border-slate-400",
                    )}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
                    aria-label={
                      showCurrentPassword
                        ? "Hide current password"
                        : "Show current password"
                    }
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <FieldError
                  id="profile-current-password-error"
                  error={passwordErrors.current_password}
                />
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <label
                    htmlFor="new_password"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    New Password
                    <RequiredAsterisk />
                  </label>
                  <PasswordInfoButton
                    open={showPasswordGuidelines}
                    onToggle={() => setShowPasswordGuidelines((prev) => !prev)}
                    controlsId="profile-password-guidelines"
                  />
                </div>
                <div className="relative">
                  <input
                    id="new_password"
                    title="New Password"
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    type={showNewPassword ? "text" : "password"}
                    {...getFieldAriaProps(
                      passwordErrors.new_password,
                      "profile-new-password-error",
                      true,
                    )}
                    value={passwordForm.new_password}
                    onChange={(e) =>
                      handlePasswordChange("new_password", e.target.value)
                    }
                    className={`w-full h-9 pl-3 pr-9 text-xs sm:text-sm rounded-lg border bg-slate-50 text-slate-900 focus:bg-white focus:outline-none transition-colors ${getFieldBorderClass(
                      passwordErrors.new_password,
                      "border-slate-200 focus:border-slate-400",
                    )}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
                    aria-label={
                      showNewPassword
                        ? "Hide new password"
                        : "Show new password"
                    }
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <FieldError
                  id="profile-new-password-error"
                  error={passwordErrors.new_password}
                />
                {showPasswordGuidelines && (
                  <PasswordGuidelinesPanel
                    id="profile-password-guidelines"
                    onClose={() => setShowPasswordGuidelines(false)}
                    className="mt-2"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="confirm_password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Confirm New Password
                  <RequiredAsterisk />
                </label>
                <div className="relative">
                  <input
                    id="confirm_password"
                    title="Confirm new password"
                    autoComplete="new-password"
                    placeholder="Confirm new password"
                    type={showConfirmPassword ? "text" : "password"}
                    {...getFieldAriaProps(
                      passwordErrors.new_password2,
                      "profile-confirm-password-error",
                      true,
                    )}
                    value={passwordForm.new_password2}
                    onChange={(e) =>
                      handlePasswordChange("new_password2", e.target.value)
                    }
                    className={`w-full h-9 pl-3 pr-9 text-xs sm:text-sm rounded-lg border bg-slate-50 text-slate-900 focus:bg-white focus:outline-none transition-colors ${getFieldBorderClass(
                      passwordErrors.new_password2,
                      "border-slate-200 focus:border-slate-400",
                    )}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <FieldError
                  id="profile-confirm-password-error"
                  error={passwordErrors.new_password2}
                />
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Enter current password to authorize change
              </span>
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold leading-none whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                {savingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
