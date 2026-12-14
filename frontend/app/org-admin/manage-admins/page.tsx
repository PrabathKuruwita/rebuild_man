"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getOrganizations,
  getOrgAdmins,
  inviteOrgAdmin,
  Organization,
  User,
} from "@/lib/api";
import StandardLoader from "@/components/StandardLoader";
import { useRouter } from "next/navigation";
import { Mail, UserPlus, Eye, EyeOff, Phone } from "lucide-react";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
} from "@/components/FormPrimitives";

export default function ManageAdminsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [admins, setAdmins] = useState<User[]>([]);
  const [org, setOrg] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [isInviting, setIsInviting] = useState(false);
  const [inviteData, setInviteData] = useState({
    username: "",
    email: "",
    phone_number: "",
    password: "",
    first_name: "",
    last_name: "",
  });
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [inviteFieldErrors, setInviteFieldErrors] = useState<{
    username?: string;
    email?: string;
    password?: string;
  }>({});

  const validateInviteField = (
    field: "username" | "email" | "password",
    val: string,
  ): string | undefined => {
    if (field === "username") {
      return val.trim() ? undefined : "Username is required.";
    }
    if (field === "email") {
      if (!val.trim()) return "Email address is required.";
      if (!isValidEmail(val)) return "Please enter a valid email address.";
      return undefined;
    }
    if (!val) return "Temporary password is required.";
    if (val.length < 8) return "Password must be at least 8 characters.";
    return undefined;
  };

  useEffect(() => {
    if (!user) return;
    if (user.role !== "ORG_ADMIN") {
      router.push("/");
      return;
    }

    const fetchAdmins = async () => {
      try {
        // Find user's org
        const orgs = await getOrganizations();
        if (orgs && orgs.length > 0) {
          const userOrg = orgs[0];
          setOrg(userOrg);
          const adminsList = await getOrgAdmins(userOrg.id);
          setAdmins(adminsList);
        }
      } catch (err) {
        console.error(err);
        setError("Failed to load admins.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchAdmins();
  }, [user, router]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;

    const usernameErr = validateInviteField("username", inviteData.username);
    const emailErr = validateInviteField("email", inviteData.email);
    const passwordErr = validateInviteField("password", inviteData.password);
    setInviteFieldErrors({
      username: usernameErr,
      email: emailErr,
      password: passwordErr,
    });
    if (usernameErr || emailErr || passwordErr) return;

    setIsInviting(true);
    setInviteError("");
    setInviteSuccess("");
    try {
      await inviteOrgAdmin(org.id, inviteData);
      setInviteSuccess("Admin invited successfully!");
      setInviteData({ username: "", email: "", phone_number: "", password: "", first_name: "", last_name: "" });
      setInviteFieldErrors({});

      // Refresh list
      const adminsList = await getOrgAdmins(org.id);
      setAdmins(adminsList);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setInviteError(err.message || "Failed to invite admin.");
      } else {
        setInviteError("Failed to invite admin.");
      }
    } finally {
      setIsInviting(false);
    }
  };

  if (isLoading) {
    return <StandardLoader />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="page-header-container">
        <h1 className="page-title">Manage Organization Admins</h1>
        <p className="page-subtitle">
          {org
            ? `Manage admins for ${org.name}`
            : "Invite additional administrators"}
        </p>
      </div>
      {error && (
        <div className="mb-6 p-4 bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center gap-2">
          {error}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-8">
        {/* Admins List */}
        <div>
          <h2 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">
            Current Admins
          </h2>
          <div className="space-y-3">
            {admins.map((admin) => (
              <div
                key={admin.id}
                className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-500 font-bold text-sm">
                    {admin.first_name && admin.last_name ? (
                      `${admin.first_name.charAt(0).toUpperCase()}${admin.last_name.charAt(0).toUpperCase()}`
                    ) : (
                      admin.username.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">
                      {admin.first_name || admin.last_name ? (
                        <>
                          {admin.first_name} {admin.last_name}{" "}
                          <span className="text-xs font-normal text-slate-400">
                            ({admin.username})
                          </span>
                        </>
                      ) : (
                        admin.username
                      )}
                    </div>
                    <div className="text-sm text-slate-500">{admin.email}</div>
                  </div>
                </div>
                {admin.id === user?.id && (
                  <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded">
                    You
                  </span>
                )}
              </div>
            ))}
            {admins.length === 0 && (
              <div className="text-slate-500 text-center py-6 bg-slate-50 rounded-xl border border-slate-100 border-dashed">
                No admins found.
              </div>
            )}
          </div>
        </div>

        {/* Invite Form */}
        <div>
          <h2 className="text-lg font-bold text-slate-900 mb-4 border-b pb-2">
            Invite New Admin
          </h2>
          <form
            noValidate
            onSubmit={handleInvite}
            className="bg-white border md:col-span-1 border-slate-200 rounded-xl p-5 shadow-sm"
          >
            {inviteSuccess && (
              <div className="mb-4 p-3 bg-emerald-50 text-emerald-700 rounded-lg text-sm border border-emerald-100">
                {inviteSuccess}
              </div>
            )}
            {inviteError && (
              <div className="mb-4 p-3 bg-rose-50 text-rose-700 rounded-lg text-sm border border-rose-100">
                {inviteError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="invite-username" className="block text-sm font-semibold text-slate-700 mb-1">
                  Username
                  <RequiredAsterisk />
                </label>
                <input
                  id="invite-username"
                  type="text"
                  value={inviteData.username}
                  {...getFieldAriaProps(
                    inviteFieldErrors.username,
                    "invite-username-error",
                    true,
                  )}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInviteData({ ...inviteData, username: val });
                    if (inviteFieldErrors.username) {
                      setInviteFieldErrors((prev) => ({
                        ...prev,
                        username: validateInviteField("username", val),
                      }));
                    }
                  }}
                  onBlur={() =>
                    setInviteFieldErrors((prev) => ({
                      ...prev,
                      username: validateInviteField("username", inviteData.username),
                    }))
                  }
                  className={`w-full p-2.5 rounded-lg border transition-shadow bg-slate-50 focus:bg-white focus:outline-none ${getFieldBorderClass(
                    inviteFieldErrors.username,
                    "border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500",
                  )}`}
                  placeholder="e.g. john_smith"
                />
                <FieldError
                  id="invite-username-error"
                  error={inviteFieldErrors.username}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="invite-first-name" className="block text-sm font-semibold text-slate-700 mb-1">
                    First Name
                  </label>
                  <input
                    id="invite-first-name"
                    type="text"
                    value={inviteData.first_name}
                    onChange={(e) =>
                      setInviteData({ ...inviteData, first_name: e.target.value })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-shadow bg-slate-50 focus:bg-white"
                    placeholder="e.g. John"
                  />
                </div>
                <div>
                  <label htmlFor="invite-last-name" className="block text-sm font-semibold text-slate-700 mb-1">
                    Last Name
                  </label>
                  <input
                    id="invite-last-name"
                    type="text"
                    value={inviteData.last_name}
                    onChange={(e) =>
                      setInviteData({ ...inviteData, last_name: e.target.value })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-shadow bg-slate-50 focus:bg-white"
                    placeholder="e.g. Smith"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="invite-email" className="block text-sm font-semibold text-slate-700 mb-1">
                  Email Address
                  <RequiredAsterisk />
                </label>
                <div className="relative">
                  <Mail
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />
                  <input
                    id="invite-email"
                    type="email"
                    value={inviteData.email}
                    {...getFieldAriaProps(
                      inviteFieldErrors.email,
                      "invite-email-error",
                      true,
                    )}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInviteData({ ...inviteData, email: val });
                      if (inviteFieldErrors.email) {
                        setInviteFieldErrors((prev) => ({
                          ...prev,
                          email: validateInviteField("email", val),
                        }));
                      }
                    }}
                    onBlur={() =>
                      setInviteFieldErrors((prev) => ({
                        ...prev,
                        email: validateInviteField("email", inviteData.email),
                      }))
                    }
                    className={`w-full pl-10 p-2.5 rounded-lg border transition-shadow bg-slate-50 focus:bg-white focus:outline-none ${getFieldBorderClass(
                      inviteFieldErrors.email,
                      "border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500",
                    )}`}
                    placeholder="john@example.com"
                  />
                </div>
                <FieldError
                  id="invite-email-error"
                  error={inviteFieldErrors.email}
                />
              </div>

              <div>
                <label htmlFor="invite-phone" className="block text-sm font-semibold text-slate-700 mb-1">
                  Phone
                </label>
                <div className="relative">
                  <Phone
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />
                  <input
                    id="invite-phone"
                    type="text"
                    value={inviteData.phone_number}
                    onChange={(e) =>
                      setInviteData({ ...inviteData, phone_number: e.target.value })
                    }
                    className="w-full pl-10 p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-shadow bg-slate-50 focus:bg-white"
                    placeholder="e.g. +94 76 337 2067"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="invite-password" className="block text-sm font-semibold text-slate-700 mb-1">
                  Temporary Password
                  <RequiredAsterisk />
                </label>
                <div className="relative">
                  <input
                    id="invite-password"
                    type={showPassword ? "text" : "password"}
                    value={inviteData.password}
                    {...getFieldAriaProps(
                      inviteFieldErrors.password,
                      "invite-password-error",
                      true,
                    )}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInviteData({ ...inviteData, password: val });
                      if (inviteFieldErrors.password) {
                        setInviteFieldErrors((prev) => ({
                          ...prev,
                          password: validateInviteField("password", val),
                        }));
                      }
                    }}
                    onBlur={() =>
                      setInviteFieldErrors((prev) => ({
                        ...prev,
                        password: validateInviteField("password", inviteData.password),
                      }))
                    }
                    className={`w-full pr-10 p-2.5 rounded-lg border transition-shadow bg-slate-50 focus:bg-white focus:outline-none ${getFieldBorderClass(
                      inviteFieldErrors.password,
                      "border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500",
                    )}`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <FieldError
                  id="invite-password-error"
                  error={inviteFieldErrors.password}
                />
              </div>

              <button
                type="submit"
                disabled={isInviting}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2 mt-2 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isInviting ? (
                  "Sending Invite..."
                ) : (
                  <>
                    <UserPlus size={18} />
                    Invite Admin
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
