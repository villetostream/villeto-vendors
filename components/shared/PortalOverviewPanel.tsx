import { ClipboardCheck, Receipt, ShieldCheck, Building2, Lock } from "lucide-react";

interface PortalOverviewPanelProps {
  variant?: "login" | "invite";
  invitedByCompany?: string;
}

const FEATURES = [
  {
    icon: ClipboardCheck,
    title: "Purchase Orders & Fulfillment",
    description:
      "Acknowledge POs, schedule deliveries, declare shipments, and track buyer receipt confirmations in real time.",
  },
  {
    icon: Receipt,
    title: "Streamlined Invoicing & Payouts",
    description:
      "Submit compliant invoices directly against accepted deliveries with transparent payment terms and status tracking.",
  },
  {
    icon: Building2,
    title: "Multi-Company Network",
    description:
      "Manage relationships, business sites, and verification documents across all your enterprise buyers in one workspace.",
  },
];

export function PortalOverviewPanel({
  variant = "login",
  invitedByCompany,
}: PortalOverviewPanelProps) {
  const isInvite = variant === "invite";

  return (
    <div className="flex flex-col justify-center space-y-6 text-left">
      <div className="inline-flex items-center gap-2 self-start rounded-full border border-primary/25 bg-white/80 backdrop-blur-sm px-3.5 py-1.5 text-xs font-semibold text-[#0f1d2b] shadow-2xs">
        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
        Villeto Vendor Portal
      </div>

      <div className="space-y-3">
        <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0f1d2b] leading-[1.15]">
          {isInvite
            ? invitedByCompany
              ? `Collaborate with ${invitedByCompany} on Villeto.`
              : "Your enterprise vendor workspace, ready in minutes."
            : "Orders, deliveries, and payouts in one place."}
        </h2>
        <p className="text-sm sm:text-base text-[#3b5568] leading-relaxed max-w-lg">
          {isInvite
            ? "Villeto connects verified suppliers with enterprise procurement teams—making it simple to accept purchase orders, coordinate deliveries, and get paid faster."
            : "Sign in to manage purchase orders, submit shipment notices, resolve delivery exceptions, and invoice enterprise buyers with full visibility."}
        </p>
      </div>

      <div className="space-y-3.5 pt-1">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="flex items-start gap-3.5 rounded-xl border border-white/80 bg-white/65 backdrop-blur-sm p-3.5 shadow-2xs"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0f1d2b]">
                  {feature.title}
                </p>
                <p className="text-xs text-[#4a6275] leading-relaxed">
                  {feature.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[#4a6275]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Verified supplier network
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Encrypted vendor workspace
        </span>
      </div>
    </div>
  );
}
