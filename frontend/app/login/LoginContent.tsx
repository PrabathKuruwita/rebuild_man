"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { registerOrgAdmin, getSystemStats } from "@/lib/api";
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
} from "@/components/FormPrimitives";
import {
  PasswordInfoButton,
  PasswordGuidelinesPanel,
} from "@/components/PasswordInfoPopover";
import {
  LogIn,
  HandHeart,
  Building2,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import T from "@/components/T";
import { msg, useLanguage, useT, type TextKey } from "@/lib/i18n";

// The phone rules and flags of every country are large, and signing in does not
// need them. They are downloaded when a registration form is opened.
const PhoneNumberInput = dynamic(
  () =>
    import("@/components/PhoneNumberInput").catch(() => ({
      default: PhoneNumberLoadError,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="mb-5 h-10 animate-pulse rounded-lg border border-slate-300 bg-slate-50" />
    ),
  },
);

function PhoneNumberLoadError() {
  const t = useT();
  return (
    <p role="alert" className="text-xs text-red-600">
      {t("This field could not be loaded. Please check your connection and reload the page.")}
    </p>
  );
}

type Mode = "login" | "register" | "org-admin";

const modes: {
  id: Mode;
  label: TextKey;
  icon: React.ElementType;
  tagline: TextKey;
}[] = [
    { id: "login", label: msg("Sign In"), icon: LogIn, tagline: msg("Already a member") },
    {
      id: "register",
      label: msg("Donor Register"),
      icon: HandHeart,
      tagline: msg("Start giving today"),
    },
    {
      id: "org-admin",
      label: msg("Organization Register"),
      icon: Building2,
      tagline: msg("List your hospital"),
    },
  ];

const ORG_TYPE_OPTIONS = [
  { value: "HOSPITAL", label: msg("Hospital") },
  { value: "CLINIC", label: msg("Clinic") },
  { value: "SCHOOL", label: msg("School") },
  { value: "NGO", label: msg("NGO") },
  { value: "CHARITY", label: msg("Charity") },
  { value: "GOVERNMENT", label: msg("Government") },
  { value: "OTHER", label: msg("Other") },
];

const PasswordInput = ({
  id,
  value,
  onChange,
  onBlur,
  error,
  errorId,
  placeholder = "••••••••",
}: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  error?: string;
  errorId?: string;
  placeholder?: string;
}) => {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        id={id}
        type={show ? "text" : "password"}
        placeholder={placeholder}
        {...getFieldAriaProps(error, errorId || `${id}-error`, true)}
        className={`form-input block w-full pl-9 pr-10 bg-white ${getFieldBorderClass(error, "")}`}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
        aria-label={show ? t("Hide password") : t("Show password")}
        tabIndex={-1}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
};

const IconInput = ({
  id,
  type = "text",
  placeholder,
  icon: Icon,
  value,
  onChange,
  onBlur,
  error,
  errorId,
}: {
  id: string;
  type?: string;
  placeholder: string;
  icon: React.ElementType;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  error?: string;
  errorId?: string;
}) => (
  <div className="relative">
    <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
    <input
      id={id}
      type={type}
      placeholder={placeholder}
      {...getFieldAriaProps(error, errorId || `${id}-error`, true)}
      className={`form-input block w-full pl-9 pr-3 bg-white ${getFieldBorderClass(error, "")}`}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
    />
  </div>
);

export default function LoginContent() {
  const t = useT();
  const language = useLanguage();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const { login, register: authRegister } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  const [verifiedOrgsCount, setVerifiedOrgsCount] = useState<number | null>(null);

  useEffect(() => {
    async function loadStats() {
      try {
        const stats = await getSystemStats();
        if (stats && typeof stats.verified_hospitals === "number") {
          setVerifiedOrgsCount(stats.verified_hospitals);
        }
      } catch (err) {
        console.warn("Failed to fetch system stats for login page:", err);
      }
    }
    loadStats();
  }, []);

  // Common form states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Register specific states
  const [email, setEmail] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  // Org Admin specific states
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [selectedOrgName, setSelectedOrgName] = useState("");
  const [selectedOrgType, setSelectedOrgType] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showPasswordGuidelines, setShowPasswordGuidelines] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const tab = (searchParams.get("tab") as Mode) || "login";
    queueMicrotask(() => {
      setActiveTab(tab);
      setError(null);
      setFieldErrors({});
      setAgreedToTerms(false);
      setShowPasswordGuidelines(false);
    });
  }, [searchParams]);

  const handleTabChange = (tab: Mode) => {
    setActiveTab(tab);
    setRegistered(false);
    setError(null);
    setFieldErrors({});
    // Reset form fields when switching tabs
    setUsername("");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setPhoneNumber("");
    setFirstName("");
    setLastName("");
    setSelectedOrgName("");
    setSelectedOrgType("");
    setAgreedToTerms(false);
    setShowPasswordGuidelines(false);
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateField = (
    field: string,
    overrideValue?: string,
  ): string | undefined => {
    const val = overrideValue !== undefined ? overrideValue : "";
    switch (field) {
      case "firstName":
        return (overrideValue ?? firstName).trim()
          ? undefined
          : t("First name is required.");
      case "lastName":
        return (overrideValue ?? lastName).trim()
          ? undefined
          : t("Last name is required.");
      case "username":
        return (overrideValue ?? username).trim()
          ? undefined
          : t("Username is required.");
      case "email": {
        const em = (overrideValue ?? email).trim();
        if (!em) return t("Email address is required.");
        if (!isValidEmail(em)) return t("Please enter a valid email address.");
        return undefined;
      }
      case "password": {
        const pw = overrideValue ?? password;
        if (!pw) return t("Password is required.");
        if (activeTab !== "login") {
          if (pw !== pw.trim()) {
            return t("Password cannot start or end with spaces.");
          }
          if (pw.length < 8) {
            return t("Password must be at least 8 characters.");
          }
        }
        return undefined;
      }
      case "confirmPassword": {
        const cpw = overrideValue ?? confirmPassword;
        if (!cpw) return t("Please confirm your password.");
        if (cpw !== password) return t("Passwords do not match.");
        return undefined;
      }
      case "orgName":
        return (overrideValue ?? selectedOrgName).trim()
          ? undefined
          : t("Organization name is required.");
      case "orgType":
        return (overrideValue ?? selectedOrgType).trim()
          ? undefined
          : t("Please select an organization type.");
      case "terms":
        return val === "true" || agreedToTerms
          ? undefined
          : t("You must agree to the Terms of Service and Privacy Policy to continue.");
      default:
        return undefined;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (activeTab === "login") {
      for (const f of ["username", "password"]) {
        const msg = validateField(f);
        if (msg) nextErrors[f] = msg;
      }
    } else if (activeTab === "register") {
      for (const f of [
        "firstName",
        "lastName",
        "username",
        "email",
        "password",
        "confirmPassword",
        "terms",
      ]) {
        const msg = validateField(f);
        if (msg) nextErrors[f] = msg;
      }
    } else if (activeTab === "org-admin") {
      for (const f of [
        "orgName",
        "orgType",
        "firstName",
        "lastName",
        "username",
        "email",
        "password",
        "confirmPassword",
        "terms",
      ]) {
        const msg = validateField(f);
        if (msg) nextErrors[f] = msg;
      }
    }
    if (activeTab !== "login") {
      try {
        const { validatePhoneNumber } = await import(
          "@/components/PhoneNumberInput"
        );
        const msg = validatePhoneNumber(phoneNumber, {
          required: true,
          requiredMessage: t("Phone number is required."),
          translation: { t, language },
        });
        if (msg) nextErrors.phoneNumber = msg;
      } catch {
        setError(
          t("The phone number could not be checked. Please check your connection and reload the page."),
        );
        return;
      }
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    // Hard gate: never submit registrations unless Terms & Conditions is ticked
    if (
      (activeTab === "register" || activeTab === "org-admin") &&
      !agreedToTerms
    ) {
      setFieldErrors((prev) => ({
        ...prev,
        terms: t(
          "You must agree to the Terms of Service and Privacy Policy to continue.",
        ),
      }));
      return;
    }

    setLoading(true);

    try {
      if (activeTab === "login") {
        await login(username, password);
      } else if (activeTab === "register") {
        await authRegister({
          username,
          email,
          password,
          password2: confirmPassword,
          phone_number: phoneNumber,
          first_name: firstName,
          last_name: lastName,
        });
      } else if (activeTab === "org-admin") {
        await registerOrgAdmin({
          username,
          email,
          password,
          password2: confirmPassword,
          phone_number: phoneNumber,
          first_name: firstName,
          last_name: lastName,
          organization_name: selectedOrgName,
          organization_type: selectedOrgType,
        });
        handleTabChange("login");
        setRegistered(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("An error occurred"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] sm:min-h-[calc(100vh-5rem)] bg-gray-50 flex flex-col justify-center overflow-x-clip">
      <div className="relative flex-1 flex flex-col justify-center min-w-0">
        {/* Decorative top background */}
        <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-blue-100/60 to-transparent pointer-events-none" />

        <section className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative pt-5 pb-24 sm:py-6">
          {/* Header Text */}
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white/70 px-3 py-1 text-xs font-medium text-gray-500 backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-green-500" />
              {t("Secure access to NeedMap")}
            </span>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight sm:text-3xl text-gray-900">
              {t("Sign in or join the donation network")}
            </h1>
            <p className="mt-1.5 text-sm text-gray-500">
              {t("Choose how you want to continue: Sign in to your account, Register as a donor, or Register your organization.")}
            </p>
          </div>

          {/* Mode selector */}
          <div className="mx-auto mt-4 max-w-3xl">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {modes.map((m) => {
                const Icon = m.icon;
                const active = activeTab === m.id;

                // Active colors based on tab
                let activeBorderColor = "border-primary";
                let activeBgColor = "bg-teal-50";

                let activeCheckColor = "text-primary";

                if (m.id === "register") {
                  activeBorderColor = "border-sky-500";
                  activeBgColor = "bg-sky-50";

                  activeCheckColor = "text-sky-500";
                } else if (m.id === "org-admin") {
                  activeBorderColor = "border-rose-500";
                  activeBgColor = "bg-rose-50";

                  activeCheckColor = "text-rose-500";
                }

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleTabChange(m.id)}
                    className={`group flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left transition-all ${active
                        ? `${activeBorderColor} ${activeBgColor} shadow-sm`
                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                      }`}
                  >
                    <span
                      className={`flex shrink-0 items-center justify-center transition-colors ${active
                          ? activeCheckColor
                          : "text-gray-400 group-hover:text-gray-600"
                        }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-900 leading-tight">
                        {t(m.label)}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {t(m.tagline)}
                      </span>
                    </span>
                    {active && (
                      <CheckCircle2
                        className={`ml-auto h-4 w-4 shrink-0 ${activeCheckColor}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main content grid */}
          <div className="mx-auto mt-4 grid grid-cols-1 min-w-0 max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_310px] lg:items-stretch">
            {/* Active Card Container */}
            <div className="w-full min-w-0">
              <div className="h-full w-full min-w-0 bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden animate-fade-in-up flex flex-col justify-center">
                <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-6 min-w-0">
                  {registered && (
                    <div
                      role="status"
                      className="rounded-md bg-emerald-50 border border-emerald-200 p-3 mb-4 text-sm font-medium text-emerald-800"
                    >
                      {t("Registration submitted! Awaiting system administrator approval.")}
                    </div>
                  )}
                  {/* Common Error Display */}
                  {error && (
                    <div className="rounded-md bg-red-50 p-3 mb-4">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <svg
                            className="h-5 w-5 text-red-400"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </div>
                        <div className="ml-3">
                          <h3 className="text-sm font-medium text-red-800">
                            {t("Error")}
                          </h3>
                          <div className="mt-1 text-sm text-red-700">
                            <p>{error}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SignIn View */}
                  {activeTab === "login" && (
                    <>
                      <div className="mb-4 flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
                          <LogIn className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-xl font-bold text-gray-900 leading-tight">
                            {t("Welcome back")}
                          </h2>
                          <p className="text-xs sm:text-sm text-gray-500">
                            {t("Sign in to manage your donations and track impact.")}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="username"
                            className="block text-sm font-medium text-gray-700 mb-1"
                          >
                            {t("Username")}
                          </label>
                          <IconInput
                            id="username"
                            placeholder="jane_doe"
                            icon={User}
                            value={username}
                            onChange={(e) => {
                              setUsername(e.target.value);
                              clearFieldError("username");
                            }}
                            error={fieldErrors.username}
                            errorId="login-username-error"
                          />
                          <FieldError id="login-username-error" error={fieldErrors.username} />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label
                              htmlFor="password"
                              className="block text-sm font-medium text-gray-700"
                            >
                              {t("Password")}
                            </label>
                            <Link
                              href="/forgot-password"
                              className="text-xs font-medium text-primary hover:text-teal-600"
                            >
                              {t("Forgot password?")}
                            </Link>
                          </div>
                          <PasswordInput
                            id="password"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              clearFieldError("password");
                            }}
                            error={fieldErrors.password}
                            errorId="login-password-error"
                          />
                          <FieldError id="login-password-error" error={fieldErrors.password} />
                        </div>

                        <div className="flex items-center gap-2 pt-1 pb-1">
                          <input
                            id="remember"
                            type="checkbox"
                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          />
                          <label
                            htmlFor="remember"
                            className="text-sm text-gray-600"
                          >
                            {t("Remember me")}
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="btn rounded-full bg-primary hover:bg-teal-700 text-white w-full flex items-center justify-center gap-2 py-2.5 px-4 disabled:opacity-50"
                        >
                          {loading ? t("Signing in...") : t("Sign In")}{" "}
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <p className="text-center text-sm text-gray-500 pt-1">
                          {t("New here?")}{" "}
                          <button
                            type="button"
                            onClick={() => handleTabChange("register")}
                            className="font-medium text-primary hover:underline"
                          >
                            {t("Create an account")}
                          </button>
                        </p>
                      </div>
                    </>
                  )}

                  {/* Donor Register View */}
                  {activeTab === "register" && (
                    <>
                      <div className="mb-4 flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-500 shadow-sm">
                          <HandHeart className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-xl font-bold text-gray-900 leading-tight">
                            {t("Join as a Donor")}
                          </h2>
                          <p className="text-xs sm:text-sm text-gray-500">
                            {t("Create your free donor account and contribute to verified hospital needs.")}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="donorFirstName"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Donor first name")}
                              <RequiredAsterisk />
                            </label>
                            <input
                              id="donorFirstName"
                              type="text"
                              placeholder="John"
                              {...getFieldAriaProps(
                                fieldErrors.firstName,
                                "donor-first-name-error",
                                true,
                              )}
                              className={`form-input block w-full bg-white ${getFieldBorderClass(fieldErrors.firstName, "")}`}
                              value={firstName}
                              onChange={(e) => {
                                setFirstName(e.target.value);
                                clearFieldError("firstName");
                              }}
                            />
                            <FieldError
                              id="donor-first-name-error"
                              error={fieldErrors.firstName}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="donorLastName"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Donor last name")}
                              <RequiredAsterisk />
                            </label>
                            <input
                              id="donorLastName"
                              type="text"
                              placeholder="Doe"
                              {...getFieldAriaProps(
                                fieldErrors.lastName,
                                "donor-last-name-error",
                                true,
                              )}
                              className={`form-input block w-full bg-white ${getFieldBorderClass(fieldErrors.lastName, "")}`}
                              value={lastName}
                              onChange={(e) => {
                                setLastName(e.target.value);
                                clearFieldError("lastName");
                              }}
                            />
                            <FieldError
                              id="donor-last-name-error"
                              error={fieldErrors.lastName}
                            />
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="reg-username"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            {t("Donor username")}
                            <RequiredAsterisk />
                          </label>
                          <IconInput
                            id="reg-username"
                            placeholder="john_doe"
                            icon={User}
                            value={username}
                            onChange={(e) => {
                              setUsername(e.target.value);
                              clearFieldError("username");
                            }}
                            error={fieldErrors.username}
                            errorId="donor-username-error"
                          />
                          <FieldError
                            id="donor-username-error"
                            error={fieldErrors.username}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="phone"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            {t("Phone number")}
                            <RequiredAsterisk />
                          </label>
                          <PhoneNumberInput
                            id="phone"
                            name="phone_number"
                            value={phoneNumber}
                            required
                            onChange={(val) => {
                              setPhoneNumber(val);
                              clearFieldError("phoneNumber");
                            }}
                            error={fieldErrors.phoneNumber}
                            errorId="donor-phone-error"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="email"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            {t("Email address")}
                            <RequiredAsterisk />
                          </label>
                          <IconInput
                            id="email"
                            type="email"
                            placeholder="you@example.com"
                            icon={Mail}
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              clearFieldError("email");
                            }}
                            error={fieldErrors.email}
                            errorId="donor-email-error"
                          />
                          <FieldError
                            id="donor-email-error"
                            error={fieldErrors.email}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <div className="flex items-center gap-1.5 mb-1">
                              <label
                                htmlFor="reg-password"
                                className="block text-xs font-medium text-gray-700"
                              >
                                {t("Password")}
                                <RequiredAsterisk />
                              </label>
                              <PasswordInfoButton
                                open={showPasswordGuidelines}
                                onToggle={() =>
                                  setShowPasswordGuidelines((prev) => !prev)
                                }
                                controlsId="donor-password-guidelines"
                              />
                            </div>
                            <PasswordInput
                              id="reg-password"
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                clearFieldError("password");
                              }}
                              error={fieldErrors.password}
                              errorId="donor-password-error"
                            />
                            <FieldError
                              id="donor-password-error"
                              error={fieldErrors.password}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="confirmPassword"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Confirm")}
                              <RequiredAsterisk />
                            </label>
                            <PasswordInput
                              id="confirmPassword"
                              value={confirmPassword}
                              onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                clearFieldError("confirmPassword");
                              }}
                              error={fieldErrors.confirmPassword}
                              errorId="donor-confirm-error"
                            />
                            <FieldError
                              id="donor-confirm-error"
                              error={fieldErrors.confirmPassword}
                            />
                          </div>
                        </div>

                        {showPasswordGuidelines && (
                          <PasswordGuidelinesPanel
                            id="donor-password-guidelines"
                            onClose={() => setShowPasswordGuidelines(false)}
                          />
                        )}

                        <div>
                          <div
                            className={`flex items-start gap-2 rounded-md p-2.5 border transition-colors ${
                              fieldErrors.terms
                                ? "bg-red-50/50 border-red-400"
                                : "bg-gray-50 border-gray-100"
                            }`}
                          >
                            <input
                              id="terms"
                              type="checkbox"
                              checked={agreedToTerms}
                              aria-required="true"
                              aria-invalid={Boolean(fieldErrors.terms) || undefined}
                              aria-describedby={
                                fieldErrors.terms ? "donor-terms-error" : undefined
                              }
                              onChange={(e) => {
                                setAgreedToTerms(e.target.checked);
                                if (e.target.checked) clearFieldError("terms");
                              }}
                              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-sky-500 focus:ring-sky-500 cursor-pointer"
                            />
                            <label
                              htmlFor="terms"
                              className="text-xs text-gray-500 leading-relaxed cursor-pointer"
                            >
                              <T
                                text="I agree to NeedMap's {terms} and {privacy}."
                                values={{
                                  terms: (
                                    <Link href="/terms" className="text-sky-600 hover:underline">
                                      {t("Terms of Service")}
                                    </Link>
                                  ),
                                  privacy: (
                                    <Link href="/privacy" className="text-sky-600 hover:underline">
                                      {t("Privacy Policy")}
                                    </Link>
                                  ),
                                }}
                              />
                            </label>
                          </div>
                          <FieldError
                            id="donor-terms-error"
                            error={fieldErrors.terms}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={loading || !agreedToTerms}
                          aria-disabled={loading || !agreedToTerms}
                          title={
                            !agreedToTerms
                              ? t("Please agree to the Terms of Service and Privacy Policy first")
                              : undefined
                          }
                          className="btn rounded-full bg-sky-500 hover:bg-sky-600 text-white shadow-sky-500/15 w-full flex items-center justify-center gap-2 py-2.5 px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading ? t("Creating...") : t("Create Donor Account")}{" "}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}

                  {/* Org Admin Register View */}
                  {activeTab === "org-admin" && (
                    <>
                      <div className="mb-4 flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-500 shadow-sm">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-xl font-bold text-gray-900 leading-tight">
                            {t("Register Your Organization")}
                          </h2>
                          <p className="text-xs sm:text-sm text-gray-500">
                            {t("Verification required after submission.")}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr] gap-3">
                          <div>
                            <label
                              htmlFor="orgName"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Organization name")}
                              <RequiredAsterisk />
                            </label>
                            <IconInput
                              id="orgName"
                              placeholder="National Hospital Colombo"
                              icon={Building2}
                              value={selectedOrgName}
                              onChange={(e) => {
                                setSelectedOrgName(e.target.value);
                                clearFieldError("orgName");
                              }}
                              error={fieldErrors.orgName}
                              errorId="org-name-error"
                            />
                            <FieldError
                              id="org-name-error"
                              error={fieldErrors.orgName}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="orgType"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Organization type")}
                              <RequiredAsterisk />
                            </label>
                            <select
                              id="orgType"
                              {...getFieldAriaProps(
                                fieldErrors.orgType,
                                "org-type-error",
                                true,
                              )}
                              className={`form-select ${getFieldBorderClass(fieldErrors.orgType, "")}`}
                              value={selectedOrgType}
                              onChange={(e) => {
                                setSelectedOrgType(e.target.value);
                                clearFieldError("orgType");
                              }}
                            >
                              <option value="" disabled>
                                {t("Select type")}
                              </option>
                              {ORG_TYPE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {t(opt.label)}
                                </option>
                              ))}
                            </select>
                            <FieldError
                              id="org-type-error"
                              error={fieldErrors.orgType}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="firstName"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Admin first name")}
                              <RequiredAsterisk />
                            </label>
                            <input
                              id="firstName"
                              type="text"
                              placeholder="Jane"
                              {...getFieldAriaProps(
                                fieldErrors.firstName,
                                "org-first-name-error",
                                true,
                              )}
                              className={`form-input block w-full bg-white ${getFieldBorderClass(fieldErrors.firstName, "")}`}
                              value={firstName}
                              onChange={(e) => {
                                setFirstName(e.target.value);
                                clearFieldError("firstName");
                              }}
                            />
                            <FieldError
                              id="org-first-name-error"
                              error={fieldErrors.firstName}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="lastName"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Admin last name")}
                              <RequiredAsterisk />
                            </label>
                            <input
                              id="lastName"
                              type="text"
                              placeholder="Smith"
                              {...getFieldAriaProps(
                                fieldErrors.lastName,
                                "org-last-name-error",
                                true,
                              )}
                              className={`form-input block w-full bg-white ${getFieldBorderClass(fieldErrors.lastName, "")}`}
                              value={lastName}
                              onChange={(e) => {
                                setLastName(e.target.value);
                                clearFieldError("lastName");
                              }}
                            />
                            <FieldError
                              id="org-last-name-error"
                              error={fieldErrors.lastName}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="orgUsername"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Admin username")}
                              <RequiredAsterisk />
                            </label>
                            <IconInput
                              id="orgUsername"
                              placeholder="jane_smith"
                              icon={User}
                              value={username}
                              onChange={(e) => {
                                setUsername(e.target.value);
                                clearFieldError("username");
                              }}
                              error={fieldErrors.username}
                              errorId="org-username-error"
                            />
                            <FieldError
                              id="org-username-error"
                              error={fieldErrors.username}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="orgEmail"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Official email")}
                              <RequiredAsterisk />
                            </label>
                            <IconInput
                              id="orgEmail"
                              type="email"
                              placeholder="admin@hospital.lk"
                              icon={Mail}
                              value={email}
                              onChange={(e) => {
                                setEmail(e.target.value);
                                clearFieldError("email");
                              }}
                              error={fieldErrors.email}
                              errorId="org-email-error"
                            />
                            <FieldError
                              id="org-email-error"
                              error={fieldErrors.email}
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="orgPhone"
                            className="block text-xs font-medium text-gray-700 mb-1"
                          >
                            {t("Phone")}
                            <RequiredAsterisk />
                          </label>
                          <PhoneNumberInput
                            id="orgPhone"
                            name="phone_number"
                            value={phoneNumber}
                            required
                            onChange={(val) => {
                              setPhoneNumber(val);
                              clearFieldError("phoneNumber");
                            }}
                            error={fieldErrors.phoneNumber}
                            errorId="org-phone-error"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <div className="flex items-center gap-1.5 mb-1">
                              <label
                                htmlFor="orgPassword"
                                className="block text-xs font-medium text-gray-700"
                              >
                                {t("Password")}
                                <RequiredAsterisk />
                              </label>
                              <PasswordInfoButton
                                open={showPasswordGuidelines}
                                onToggle={() =>
                                  setShowPasswordGuidelines((prev) => !prev)
                                }
                                controlsId="org-password-guidelines"
                              />
                            </div>
                            <PasswordInput
                              id="orgPassword"
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                clearFieldError("password");
                              }}
                              error={fieldErrors.password}
                              errorId="org-password-error"
                            />
                            <FieldError
                              id="org-password-error"
                              error={fieldErrors.password}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="orgConfirm"
                              className="block text-xs font-medium text-gray-700 mb-1"
                            >
                              {t("Confirm")}
                              <RequiredAsterisk />
                            </label>
                            <PasswordInput
                              id="orgConfirm"
                              value={confirmPassword}
                              onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                clearFieldError("confirmPassword");
                              }}
                              error={fieldErrors.confirmPassword}
                              errorId="org-confirm-error"
                            />
                            <FieldError
                              id="org-confirm-error"
                              error={fieldErrors.confirmPassword}
                            />
                          </div>
                        </div>

                        {showPasswordGuidelines && (
                          <PasswordGuidelinesPanel
                            id="org-password-guidelines"
                            onClose={() => setShowPasswordGuidelines(false)}
                          />
                        )}

                        <div>
                          <div
                            className={`flex items-start gap-2 rounded-md p-2.5 border transition-colors ${
                              fieldErrors.terms
                                ? "bg-red-50/50 border-red-400"
                                : "bg-gray-50 border-gray-100"
                            }`}
                          >
                            <input
                              id="org-terms"
                              type="checkbox"
                              checked={agreedToTerms}
                              aria-required="true"
                              aria-invalid={Boolean(fieldErrors.terms) || undefined}
                              aria-describedby={
                                fieldErrors.terms ? "org-terms-error" : undefined
                              }
                              onChange={(e) => {
                                setAgreedToTerms(e.target.checked);
                                if (e.target.checked) clearFieldError("terms");
                              }}
                              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-rose-500 focus:ring-rose-500 cursor-pointer"
                            />
                            <label
                              htmlFor="org-terms"
                              className="text-xs text-gray-500 leading-relaxed cursor-pointer"
                            >
                              <T
                                text="I agree to NeedMap's {terms} and {privacy}."
                                values={{
                                  terms: (
                                    <Link href="/terms" className="text-rose-600 hover:underline">
                                      {t("Terms of Service")}
                                    </Link>
                                  ),
                                  privacy: (
                                    <Link href="/privacy" className="text-rose-600 hover:underline">
                                      {t("Privacy Policy")}
                                    </Link>
                                  ),
                                }}
                              />
                            </label>
                          </div>
                          <FieldError
                            id="org-terms-error"
                            error={fieldErrors.terms}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={loading || !agreedToTerms}
                          aria-disabled={loading || !agreedToTerms}
                          title={
                            !agreedToTerms
                              ? t("Please agree to the Terms of Service and Privacy Policy first")
                              : undefined
                          }
                          className="btn rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/15 w-full flex items-center justify-center gap-2 py-2.5 px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading
                            ? t("Submitting...")
                            : t("Submit for Verification")}{" "}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </div>
            </div>

            {/* Trust Panel sidebar (stacked below form on mobile/tablet, sidebar on desktop) */}
            <aside className="rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden flex flex-col min-w-0">
              <div className="p-4 sm:p-5 flex flex-col flex-1">
                <h3 className="text-base font-semibold text-gray-900">
                  {t("Why NeedMap?")}
                </h3>
                <ul className="mt-3 space-y-3 text-xs leading-relaxed">
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                    <div className="text-gray-600 min-w-0">
                      <strong className="text-gray-900">{t("AI-Powered Need Extraction:")}</strong>
                      <p>{t("Automatically extract and list resource needs directly from uploaded official request documents using our integrated AI processor.")}</p>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                    <div className="text-gray-600 min-w-0">
                      <strong className="text-gray-900">{t("Verified Organization Demands:")}</strong>
                      <p>{t("Direct connection to authenticated organization administrators who register real-time, verified urgent requirements.")}</p>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                    <div className="text-gray-600 min-w-0">
                      <strong className="text-gray-900">{t("Structured Delivery Tracking:")}</strong>
                      <p>{t("Clear workflow to pledge contributions, track confirmation status, and receive physical validation receipts upon successful delivery.")}</p>
                    </div>
                  </li>
                </ul>
                {verifiedOrgsCount !== null && verifiedOrgsCount > 0 && (
                  <div className="mt-auto pt-4">
                    <div className="rounded-md bg-gray-50 p-3.5 border border-gray-100">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                        {t("Trusted by")}
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-gray-900">
                        {verifiedOrgsCount === 1
                          ? t("1 organization")
                          : t("{n} organizations", { n: verifiedOrgsCount })}
                      </p>
                      <p className="text-xs text-gray-500">
                        {t("across the country")}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>
      </div>
    </div>
  );
}
