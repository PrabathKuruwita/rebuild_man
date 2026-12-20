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
import LoadingSpinner from "@/components/LoadingSpinner";
import { useRouter } from "next/navigation";
import { Mail, UserPlus, Eye, EyeOff, Phone, Users } from "lucide-react";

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

  useEffect(() => {
    if (!user) return;
    if (user.role !== "ORG_ADMIN") {
      router.push("/");
      return;
    }

    const fetchAdmins = async () => {
      try {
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
    setIsInviting(true);
    setInviteError("");
    setInviteSuccess("");
    try {
      await inviteOrgAdmin(org.id, inviteData);
      setInviteSuccess("Admin invited successfully!");
      setInviteData({
        username: "",
        email: "",
        phone_number: "",
        password: "",
        first_name: "",
        last_name: "",
      });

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
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="admin-flat min-h-screen bg-slate-50 pb-8 font-sans">
      {/* Compact Enterprise Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">
            Manage Organization Admins
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {org ? `Manage admins for ${org.name}` : "Invite additional administrators"}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          {admins.length} {admins.length === 1 ? "Admin" : "Admins"}
        </span>
      </div>

      {/* Main 12-Col Workspace */}
      <div className="w-full px-5 sm:px-6 lg:px-8 py-5 space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 text-rose-700 rounded-lg border border-rose-200 text-xs font-medium flex items-center gap-2">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Current Admins */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Current Admins
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {admins.length} active
              </span>
            </div>

            {admins.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {admins.map((admin) => (
                  <div
                    key={admin.id}
                    className="px-4 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 bg-teal-50 text-primary border border-teal-200/70 rounded-full flex items-center justify-center font-semibold text-xs shrink-0">
                        {admin.first_name && admin.last_name
                          ? `${admin.first_name.charAt(0).toUpperCase()}${admin.last_name.charAt(0).toUpperCase()}`
                          : admin.username.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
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
                        <div className="text-xs text-slate-500 truncate">
                          {admin.email}
                        </div>
                      </div>
                    </div>
                    {admin.id === user?.id && (
                      <span className="px-2 py-0.5 bg-teal-50 text-primary border border-teal-200/70 text-[11px] font-semibold rounded-md shrink-0">
                        You
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-slate-500 text-xs text-center py-8 bg-slate-50 border-t border-slate-100">
                No admins found.
              </div>
            )}
          </div>

          {/* Right 5 Cols: Invite New Admin */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Invite New Admin
              </h2>
            </div>

            <form onSubmit={handleInvite} className="p-4 space-y-3">
              {inviteSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-medium border border-emerald-200">
                  {inviteSuccess}
                </div>
              )}
              {inviteError && (
                <div className="p-2.5 bg-rose-50 text-rose-700 rounded-lg text-xs font-medium border border-rose-200">
                  {inviteError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={inviteData.username}
                  onChange={(e) =>
                    setInviteData({ ...inviteData, username: e.target.value })
                  }
                  required
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                  placeholder="e.g. john_smith"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={inviteData.first_name}
                    onChange={(e) =>
                      setInviteData({
                        ...inviteData,
                        first_name: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                    placeholder="e.g. John"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={inviteData.last_name}
                    onChange={(e) =>
                      setInviteData({
                        ...inviteData,
                        last_name: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                    placeholder="e.g. Smith"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={15}
                  />
                  <input
                    type="email"
                    value={inviteData.email}
                    onChange={(e) =>
                      setInviteData({ ...inviteData, email: e.target.value })
                    }
                    required
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                    placeholder="john@example.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Phone
                </label>
                <div className="relative">
                  <Phone
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={15}
                  />
                  <input
                    type="text"
                    value={inviteData.phone_number}
                    onChange={(e) =>
                      setInviteData({
                        ...inviteData,
                        phone_number: e.target.value,
                      })
                    }
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                    placeholder="e.g. +94 76 337 2067"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Temporary Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={inviteData.password}
                    onChange={(e) =>
                      setInviteData({ ...inviteData, password: e.target.value })
                    }
                    required
                    className="w-full pl-3 pr-9 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isInviting}
                className="w-full py-2 px-4 bg-primary hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 mt-1 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isInviting ? (
                  "Sending Invite..."
                ) : (
                  <>
                    <UserPlus size={15} />
                    Invite Admin
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
