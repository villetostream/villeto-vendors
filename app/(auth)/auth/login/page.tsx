"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { VilletoLogo } from "@/components/shared/VilletoLogo";
import { PortalOverviewPanel } from "@/components/shared/PortalOverviewPanel";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/Label";
import { useLogin } from "@/lib/hooks/useAuth";
import { useAuthStore } from "@/lib/stores/authStore";
import { useCompanyStore } from "@/lib/stores/companyStore";
import { useOnboardingStore } from "@/lib/stores/onboardingStore";
import { isStatusActive, cn } from "@/lib/utils";
import { sanitizeRedirectPath } from "@/lib/security/redirect";
import { toast } from "sonner";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type FormData = z.infer<typeof schema>;

const ONBOARDING_STEP_ROUTES: Record<string, string> = {
  business_identity: "business-identity",
  banking_details: "banking",
  documents: "documents",
  review: "review",
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");
  const inviteEmail = searchParams.get("email");
  const inviteCompany = searchParams.get("company");
  const inviteCompanyId = searchParams.get("companyId");
  const isInvited = !!inviteCompanyId && !!inviteCompany;

  const { hydrateFromSession } = useOnboardingStore();
  const [showPassword, setShowPassword] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);

  // Hard-navigate so the browser sends the freshly-set cookies (vendorStatus,
  // approvalStatus, authToken) in the HTTP request. router.push() is a
  // client-side transition — the request goes out before js-cookie has flushed
  // the new cookies, so the edge middleware reads stale values and can either
  // redirect back to /auth/login or hang on the spinner until a manual reload.
  const hardNavigate = (href: string) => {
    window.location.href = href;
  };

  // ── Redirect if already authenticated ───────────────────────
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const loginMutation = useLogin();

  useEffect(() => {
    // If a login attempt is in progress or completed (status !== 'idle'), 
    // let the onSubmit handler manage the navigation. This useEffect is 
    // only for catching users who load the page while already authenticated.
    if (isLoading || !isAuthenticated || !user || isNavigating || loginMutation.status !== 'idle') return;

    if (inviteCompanyId) {
      // If they are already an active user (used to the dashboard), route them
      // to the organic dashboard flow so they see the sidebar.
      // If they are not active yet, keep them in the clean standalone flow.
      if (isStatusActive(user.status)) {
        router.replace(`/companies/${inviteCompanyId}`);
      } else {
        router.replace(`/invitation/${inviteCompanyId}`);
      }
      return;
    }

    if (isStatusActive(user.status)) {
      router.replace(next);
    } else {
      // Not yet active — approved-but-payment-pending, under review, or
      // rejected all land on /pending, which branches on the reason.
      router.replace("/pending");
    }
  }, [user, isAuthenticated, isLoading, isNavigating, router, next, loginMutation.status]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ 
    resolver: zodResolver(schema),
    defaultValues: {
      email: inviteEmail ?? "",
      password: "",
    }
  });

  const emailValue = watch("email");
  const passwordValue = watch("password");
  const isFormIncomplete = !emailValue?.trim() || !passwordValue?.trim();

  const onSubmit = async (data: FormData) => {
    try {
      // useLogin's mutationFn already persists the token cookie and
      // populates authStore + companyStore from the response — no need
      // to duplicate that here.
      const res = await loginMutation.mutateAsync(data);
      const { currentVendor, onboardingMode } = res.data;

      hydrateFromSession({
        vendorId: currentVendor.vendorId,
        email: currentVendor.email,
        legalName: currentVendor.legalName,
        displayName: currentVendor.displayName,
        businessIdentity: currentVendor.businessIdentity,
        bankingDetails: currentVendor.bankingDetails,
        documents: currentVendor.documents,
        onboardingMode: currentVendor.onboardingMode,
      });

      setIsNavigating(true);

      // 1. If the user logged in from an email invite link, route them directly
      // to that company's detail page so they can explicitly accept or decline.
      // This MUST happen before any active status checks.
      if (inviteCompanyId) {
        if (isStatusActive(currentVendor.status)) {
          hardNavigate(`/companies/${inviteCompanyId}`);
        } else {
          hardNavigate(`/invitation/${inviteCompanyId}`);
        }
        return;
      }

      if (isStatusActive(currentVendor.status)) {
        hardNavigate(next);
        return;
      }

      // 2. If the vendor has already submitted their profile (regardless of the
      // onboarding mode they were originally in), route directly to the 
      // status page to prevent them from bouncing through the wizard.
      const activeCo = res.data.companies?.find((c) => c.companyId === currentVendor.companyId) || res.data.companies?.[0];
      const targetCompanyId = activeCo?.companyId || currentVendor.companyId;
      const effApproval = activeCo?.approvalStatus ?? currentVendor.approvalStatus;
      const effOnboarding = activeCo?.onboardingStatus ?? currentVendor.onboardingStatus;

      if ((effApproval !== null && effApproval !== undefined) || effOnboarding === "submitted") {
        hardNavigate("/pending");
        return;
      }

      // 3. Alternatively, if the backend marked their active context as needing acceptance
      if (currentVendor.nextAction === "accept_invitation" || currentVendor.onboardingStatus?.toLowerCase() === "invited") {
        if (targetCompanyId) {
          hardNavigate(`/invitation/${targetCompanyId}`);
        } else {
          hardNavigate("/companies");
        }
        return;
      }

      // 3. Otherwise, they are a standard new or continuing vendor — route them
      // to the new multi-company onboarding layout which handles its own step routing.
      if (targetCompanyId) {
        hardNavigate(`/onboarding/${targetCompanyId}`);
      } else {
        hardNavigate("/companies");
      }
    } catch (err: unknown) {
      setIsNavigating(false);
      toast.error((err as { message?: string })?.message ?? "Invalid email or password");
    }
  };

  return (
    <div className="min-h-screen onboarding-bg flex flex-col relative overflow-hidden">
      {/* Decorative corner grids + soft ambient accents */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#1a2a3a]/8 blur-3xl"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute bottom-0 left-0 w-48 h-48 opacity-35"
        style={{ backgroundImage: "linear-gradient(rgba(43,185,176,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(43,185,176,0.18) 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
      <div className="pointer-events-none absolute bottom-0 right-0 w-48 h-48 opacity-35"
        style={{ backgroundImage: "linear-gradient(rgba(43,185,176,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(43,185,176,0.18) 1px, transparent 1px)", backgroundSize: "16px 16px" }} />

      <header className="relative z-10 px-6 py-5 max-w-6xl w-full mx-auto flex items-center justify-between">
        <VilletoLogo size="md" />
        <span className="hidden sm:inline-flex items-center text-xs font-medium text-[#4a6275]">
          Enterprise Supplier &amp; Procurement Network
        </span>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 sm:px-6 pb-12 pt-4">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-10 lg:gap-12 items-center">
          <div className="order-2 lg:order-1">
            <PortalOverviewPanel
              variant="login"
              invitedByCompany={inviteCompany ?? undefined}
            />
          </div>

          <div className="order-1 lg:order-2 w-full max-w-md mx-auto lg:ml-auto bg-white/95 backdrop-blur-sm rounded-2xl shadow-md shadow-[#0f1d2b]/5 border border-white p-8">
            <h1 className="text-2xl font-bold text-foreground text-center mb-1">
              {isInvited ? "Accept Invitation" : "Sign in as a Vendor"}
            </h1>
            <p className="text-sm text-muted-foreground text-center mb-8">
              {isInvited 
                ? `Logging in to accept invitation from ${inviteCompany}` 
                : "Enter your credentials to access your vendor account"}
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <FormField label="Email Address" required error={errors.email?.message}>
                <Input
                  type="email"
                  placeholder="Enter email address"
                  error={!!errors.email}
                  autoComplete="email"
                  readOnly={!!inviteEmail}
                  className={cn(!!inviteEmail && "bg-muted/50 cursor-default")}
                  {...register("email")}
                />
              </FormField>

              <FormField label="Password" required error={errors.password?.message}>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    error={!!errors.password}
                    autoComplete="current-password"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                <div className="flex justify-end mt-1.5">
                  <Link href="/auth/forgot-password" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </Link>
                </div>
              </FormField>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isFormIncomplete || isSubmitting || loginMutation.isPending || isNavigating}
                loading={isSubmitting || loginMutation.isPending || isNavigating}
                className="w-full mt-2"
              >
                Login
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
