import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary: "bg-pine text-white hover:bg-pine-hover",
        secondary: "bg-stone text-ink hover:bg-stone-deep border border-border",
        outline: "border border-border-strong bg-surface text-ink hover:bg-stone",
        ghost: "text-ink-muted hover:text-ink hover:bg-stone",
        danger: "bg-vermilion text-white hover:bg-[#9b3d1f]",
        dark: "bg-control text-white hover:bg-[#23272d]",
        subtle: "bg-pine-soft text-pine border border-pine-border hover:bg-[#e1ece5]",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9.5 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-9.5 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/15 disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/15 disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn("text-xs font-medium text-ink-muted tracking-[0.01em]", className)}
    {...props}
  />
));
Label.displayName = "Label";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium tracking-[0.01em] whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-stone text-ink-muted border border-border",
        pine: "bg-pine-soft text-pine border border-pine-border",
        vermilion: "bg-vermilion-soft text-vermilion border border-[#ecc4b5]",
        amber: "bg-amber-soft text-amber border border-[#ebd7a7]",
        cobalt: "bg-cobalt-soft text-cobalt border border-[#c3dceb]",
        dark: "bg-control text-white",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  }
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function Panel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-lg border border-border bg-surface", className)}
      {...props}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-stone text-ink-muted">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PrescriptionBadge({ cls }: { cls: string }) {
  if (cls === "OTC") return <Badge tone="pine">OTC</Badge>;
  if (cls === "Unknown") return <Badge tone="neutral">Verify Rx</Badge>;
  return <Badge tone="vermilion">{cls}</Badge>;
}
