"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("next") || "/";
  const { login, register } = useAuth();

  const [isSignup, setIsSignup] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isSignup) await register(fullName, email, password);
      else await login(email, password);
      router.push(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCustomer = () => {
    setIsSignup(false);
    setEmail("demo@smartshop.demo");
    setPassword("Demo1234!");
    setError(null);
  };

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-12 text-[#111315] sm:py-16">
      <div className="mx-auto max-w-md">
        {/* Card */}
        <div className="border border-[#E5E7EB] bg-[#FFFFFF] shadow-sm">
          {/* Header */}
          <div className="border-b border-[#F1F3F5] px-6 pt-6 pb-5 sm:px-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
              Member Access
            </p>
            <h1 className="mt-1 text-2xl font-extrabold uppercase tracking-[-0.03em] text-[#111315]">
              {isSignup ? "Create Account" : "Sign In"}
            </h1>
            <p className="mt-1 text-xs text-[#5C6470]">
              {redirectTo === "/checkout"
                ? "Sign in to reserve your gear and complete checkout."
                : "Access your saved bag, live order tracking, and AI Stylist history."}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-[#E5E7EB] bg-[#F8F9FA]">
            <button
              type="button"
              onClick={() => {
                setIsSignup(false);
                setError(null);
              }}
              className={`py-3 text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-200 ${
                !isSignup
                  ? "border-b-2 border-[#111315] bg-[#FFFFFF] text-[#111315]"
                  : "text-[#5C6470] hover:text-[#111315]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSignup(true);
                setError(null);
              }}
              className={`py-3 text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-200 ${
                isSignup
                  ? "border-b-2 border-[#111315] bg-[#FFFFFF] text-[#111315]"
                  : "text-[#5C6470] hover:text-[#111315]"
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="p-6 sm:p-8">
            {/* Interactive Demo Credentials Box */}
            <div className="mb-6 flex items-center justify-between gap-3 border border-dashed border-[#D8DCE2] bg-[#F8F9FA] p-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#111315]">
                  <Sparkles className="h-3 w-3 text-[#FF5500]" />
                  Demo Account
                </p>
                <p className="mt-1 truncate text-[11px] text-[#5C6470]">
                  <code className="font-semibold text-[#111315]">demo@smartshop.demo</code>
                  {" / "}
                  <code className="font-semibold text-[#111315]">Demo1234!</code>
                </p>
              </div>
              <button
                type="button"
                onClick={fillDemoCustomer}
                className="shrink-0 border border-[#111315] bg-[#FFFFFF] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#111315] transition-colors duration-200 hover:bg-[#111315] hover:text-[#FFFFFF]"
              >
                Auto-Fill
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignup && (
                <div>
                  <label
                    htmlFor="full-name"
                    className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]"
                  >
                    Full Name
                  </label>
                  <div className="mt-1.5 flex items-center border border-[#D8DCE2] bg-[#F8F9FA] px-3 focus-within:border-[#111315] focus-within:bg-[#FFFFFF]">
                    <User className="h-4 w-4 shrink-0 text-[#5C6470]" />
                    <input
                      id="full-name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Alex Mercer"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="ml-2.5 w-full bg-transparent py-2.5 text-sm text-[#111315] placeholder:text-[#5C6470]/60 outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]"
                >
                  Email Address
                </label>
                <div className="mt-1.5 flex items-center border border-[#D8DCE2] bg-[#F8F9FA] px-3 focus-within:border-[#111315] focus-within:bg-[#FFFFFF]">
                  <Mail className="h-4 w-4 shrink-0 text-[#5C6470]" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="ml-2.5 w-full bg-transparent py-2.5 text-sm text-[#111315] placeholder:text-[#5C6470]/60 outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]"
                >
                  Password
                </label>
                <div className="mt-1.5 flex items-center border border-[#D8DCE2] bg-[#F8F9FA] px-3 focus-within:border-[#111315] focus-within:bg-[#FFFFFF]">
                  <Lock className="h-4 w-4 shrink-0 text-[#5C6470]" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    placeholder="Min. 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ml-2.5 w-full bg-transparent py-2.5 text-sm text-[#111315] placeholder:text-[#5C6470]/60 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="ml-2 text-[#5C6470] transition-colors hover:text-[#111315]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="border border-[#FF5500]/30 bg-[#FF5500]/10 px-3 py-2 text-xs font-medium text-[#111315]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 bg-[#111315] py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? "Authenticating..."
                    : isSignup
                      ? "Create Account"
                      : "Sign In"}
                </span>
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>

          {/* Trust Footer */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#F1F3F5] bg-[#F8F9FA] px-6 py-3.5 text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#111315]" />
              Secure HTTP-Only Session
            </span>
            <span className="inline-flex items-center gap-1">
              <RefreshCw className="h-3 w-3 text-[#111315]" />
              Cart Auto-Sync
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-[#F8F9FA] p-16 text-xs font-bold uppercase tracking-widest text-[#5C6470]">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}