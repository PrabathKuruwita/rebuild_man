"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { ApiError, updateCurrentUser } from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import { User, Mail, Phone, Lock, UserCircle, Save, Eye, EyeOff } from "lucide-react";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
} from "@/components/FormPrimitives";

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

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Teal Header Section - Matches Theme */}
      <div className="bg-gradient-to-r from-primary to-teal-800 text-white pt-16 pb-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="inline-block px-3 py-1 bg-white/10 rounded-lg text-[10px] font-bold tracking-widest uppercase mb-3 sm:mb-4">
                User Profile
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight break-words">
                {user.username}
              </h1>
              <p className="text-teal-100 mt-2 text-xs sm:text-sm max-w-xl leading-relaxed">
                Manage your personal information and account security settings.
                Current login session is active.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Content - Matches two-column layout in Image 2 */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-20">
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
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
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
  const [profileErrors, setProfileErrors] = useState<{ email?: string }>({});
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
      if (val.length < 8) return "Password must be at least 8 characters.";
      return undefined;
    }
    if (!val) return "Please confirm your new password.";
    if (val !== form.new_password) return "New passwords does not match.";
    return undefined;
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const emailErr = validateProfileEmail(profileForm.email);
    setProfileErrors({ email: emailErr });
    if (emailErr) return;

    setIsSavingProfile(true);
    try {
      const updated = await updateCurrentUser(profileForm);
      setUser(updated);
      setMessage("Profile updated successfully.");
      setTimeout(() => setMessage(null), 3000);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.fieldErrors.email) {
        setProfileErrors({ email: err.fieldErrors.email });
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to update profile.",
        );
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);

    const currErr = validatePasswordField("current_password", passwordForm.current_password);
    const newErr = validatePasswordField("new_password", passwordForm.new_password);
    const confErr = validatePasswordField("new_password2", passwordForm.new_password2);
    setPasswordErrors({
      current_password: currErr,
      new_password: newErr,
      new_password2: confErr,
    });
    if (currErr || newErr || confErr) return;

    setIsUpdatingPassword(true);
    try {
      await updateCurrentUser(passwordForm);
      setPasswordForm({
        current_password: "",
        new_password: "",
        new_password2: "",
      });
      setPasswordErrors({});
      setMessage("Password changed successfully.");
      setTimeout(() => setMessage(null), 3000);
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
      setIsUpdatingPassword(false);
    }
  };

  return (
    <>
      {message && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4">
          <UserCircle size={20} className="text-emerald-500" />
          <span className="text-sm font-semibold">{message}</span>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4">
          <Lock size={20} className="text-rose-500" />
          <span className="text-sm font-semibold">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile Details Section */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xl shadow-slate-200/50 border border-slate-100">
          <div className="flex items-center gap-4 mb-6 sm:mb-8">
            <div className="w-12 h-12 bg-teal-50 rounded-2xl flex items-center justify-center shrink-0">
              <User className="text-primary" size={24} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Profile details
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Your basic account information
              </p>
            </div>
          </div>

          <form noValidate onSubmit={handleProfileSave} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="first_name"
                  className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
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
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-primary transition-all"
                />
              </div>
              <div>
                <label
                  htmlFor="last_name"
                  className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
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
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-primary transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
              >
                Email
                <RequiredAsterisk />
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  id="email"
                  title="Email"
                  placeholder="Email Address"
                  type="email"
                  {...getFieldAriaProps(
                    profileErrors.email,
                    "profile-email-error",
                    true,
                  )}
                  value={profileForm.email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProfileForm((p) => ({ ...p, email: val }));
                    if (profileErrors.email) {
                      setProfileErrors({ email: validateProfileEmail(val) });
                    }
                  }}
                  onBlur={() =>
                    setProfileErrors({
                      email: validateProfileEmail(profileForm.email),
                    })
                  }
                  className={`w-full bg-slate-50 border rounded-xl pl-12 pr-4 py-3 text-sm focus:outline-none transition-all ${getFieldBorderClass(
                    profileErrors.email,
                    "border-slate-100 focus:ring-4 focus:ring-teal-500/10 focus:border-primary",
                  )}`}
                />
              </div>
              <FieldError id="profile-email-error" error={profileErrors.email} />
            </div>

            <div>
              <label
                htmlFor="phone_number"
                className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
              >
                Phone Number
              </label>
              <div className="relative">
                <Phone
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  id="phone_number"
                  title="Phone Number"
                  placeholder="Phone Number"
                  value={profileForm.phone_number}
                  onChange={(e) =>
                    setProfileForm((p) => ({
                      ...p,
                      phone_number: e.target.value,
                    }))
                  }
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-primary transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingProfile}
              className="w-full bg-primary text-white rounded-xl py-3 text-sm font-bold shadow-lg shadow-teal-600/20 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
            >
              <Save size={18} />
              {isSavingProfile ? "Saving changes..." : "Save details"}
            </button>
          </form>
        </div>

        {/* Change Password Section */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xl shadow-slate-200/50 border border-slate-100">
          <div className="flex items-center gap-4 mb-6 sm:mb-8">
            <div className="w-12 h-12 bg-rose-50 rounded-2xl flex items-center justify-center shrink-0">
              <Lock className="text-rose-600" size={24} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Change password
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Keep your account secure
              </p>
            </div>
          </div>

          <form noValidate onSubmit={handlePasswordSave} className="space-y-6">
            <div>
              <label
                htmlFor="current_password"
                className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
              >
                Current password
                <RequiredAsterisk />
              </label>
              <div className="relative">
                <input
                  id="current_password"
                  title="Current Password"
                  placeholder="Current password"
                  type={showCurrentPassword ? "text" : "password"}
                  {...getFieldAriaProps(
                    passwordErrors.current_password,
                    "profile-current-password-error",
                    true,
                  )}
                  value={passwordForm.current_password}
                  onChange={(e) => {
                    const val = e.target.value;
                    const updated = { ...passwordForm, current_password: val };
                    setPasswordForm(updated);
                    if (passwordErrors.current_password) {
                      setPasswordErrors((prev) => ({
                        ...prev,
                        current_password: undefined,
                      }));
                    }
                  }}
                  onBlur={() =>
                    setPasswordErrors((prev) => ({
                      ...prev,
                      current_password: validatePasswordField(
                        "current_password",
                        passwordForm.current_password,
                      ),
                    }))
                  }
                  className={`w-full bg-slate-50 border rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none transition-all ${getFieldBorderClass(
                    passwordErrors.current_password,
                    "border-slate-100 focus:ring-4 focus:ring-teal-500/10 focus:border-primary",
                  )}`}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 rounded-lg p-1 transition-colors"
                  aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                >
                  {showCurrentPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              <FieldError
                id="profile-current-password-error"
                error={passwordErrors.current_password}
              />
            </div>

            <div>
              <label
                htmlFor="new_password"
                className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
              >
                New password
                <RequiredAsterisk />
              </label>
              <div className="relative">
                <input
                  id="new_password"
                  title="New Password"
                  placeholder="New password"
                  type={showNewPassword ? "text" : "password"}
                  {...getFieldAriaProps(
                    passwordErrors.new_password,
                    "profile-new-password-error",
                    true,
                  )}
                  value={passwordForm.new_password}
                  onChange={(e) => {
                    const val = e.target.value;
                    const updated = { ...passwordForm, new_password: val };
                    setPasswordForm(updated);
                    setPasswordErrors((prev) => ({
                      ...prev,
                      new_password:
                        val.length > 0 || prev.new_password
                          ? validatePasswordField("new_password", val, updated)
                          : undefined,
                      new_password2:
                        prev.new_password2 || updated.new_password2.length > 0
                          ? validatePasswordField(
                              "new_password2",
                              updated.new_password2,
                              updated,
                            )
                          : undefined,
                    }));
                  }}
                  onBlur={() =>
                    setPasswordErrors((prev) => ({
                      ...prev,
                      new_password: validatePasswordField(
                        "new_password",
                        passwordForm.new_password,
                      ),
                    }))
                  }
                  className={`w-full bg-slate-50 border rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none transition-all ${getFieldBorderClass(
                    passwordErrors.new_password,
                    "border-slate-100 focus:ring-4 focus:ring-teal-500/10 focus:border-primary",
                  )}`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 rounded-lg p-1 transition-colors"
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                >
                  {showNewPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              <FieldError
                id="profile-new-password-error"
                error={passwordErrors.new_password}
              />
            </div>

            <div>
              <label
                htmlFor="confirm_password"
                className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2"
              >
                Confirm new password
                <RequiredAsterisk />
              </label>
              <div className="relative">
                <input
                  id="confirm_password"
                  title="Confirm new password"
                  placeholder="Confirm new password"
                  type={showConfirmPassword ? "text" : "password"}
                  {...getFieldAriaProps(
                    passwordErrors.new_password2,
                    "profile-confirm-password-error",
                    true,
                  )}
                  value={passwordForm.new_password2}
                  onChange={(e) => {
                    const val = e.target.value;
                    const updated = { ...passwordForm, new_password2: val };
                    setPasswordForm(updated);
                    if (val.length > 0 || passwordErrors.new_password2) {
                      setPasswordErrors((prev) => ({
                        ...prev,
                        new_password2: validatePasswordField(
                          "new_password2",
                          val,
                          updated,
                        ),
                      }));
                    }
                  }}
                  onBlur={() =>
                    setPasswordErrors((prev) => ({
                      ...prev,
                      new_password2: validatePasswordField(
                        "new_password2",
                        passwordForm.new_password2,
                      ),
                    }))
                  }
                  className={`w-full bg-slate-50 border rounded-xl pl-4 pr-11 py-3 text-sm focus:outline-none transition-all ${getFieldBorderClass(
                    passwordErrors.new_password2,
                    "border-slate-100 focus:ring-4 focus:ring-teal-500/10 focus:border-primary",
                  )}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 rounded-lg p-1 transition-colors"
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
              <FieldError
                id="profile-confirm-password-error"
                error={passwordErrors.new_password2}
              />
            </div>

            <button
              type="submit"
              disabled={isUpdatingPassword}
              className="w-full bg-slate-900 text-white rounded-xl py-3 text-sm font-bold hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {isUpdatingPassword ? "Updating..." : "Update password"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
