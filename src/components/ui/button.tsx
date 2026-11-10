"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all outline-none disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        destructive:
          "bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },

      size: {
        default: "h-11 px-4 py-2 has-[svg]:px-3",
        xs: "h-9 gap-1 rounded-md px-2 text-xs has-[svg]:px-1.5",
        sm: "h-11 gap-1.5 rounded-md px-3 has-[svg]:px-2.5",
        lg: "h-12 rounded-md px-6 has-[svg]:px-4",
        icon: "size-11",
        "icon-xs": "size-9 rounded-md",
        "icon-sm": "size-11",
        "icon-lg": "size-12",
      },
    },

    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;

  /**
   * Shows a loading spinner and automatically disables the button.
   */
  loading?: boolean;

  /**
   * Optional text displayed while loading.
   *
   * Use an empty string when you only want the spinner.
   */
  loadingText?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      type = "button",
      asChild = false,
      loading = false,
      loadingText,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";

    /*
     * `loading` is only rendered by the actual button.
     * `asChild` is commonly used with Link/Dropdown trigger etc.
     */
    if (asChild) {
      return (
        <Comp
          ref={ref}
          className={cn(
            buttonVariants({
              variant,
              size,
              className,
            }),
          )}
          aria-disabled={disabled || loading}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    return (
      <Comp
        ref={ref}
        className={cn(
          buttonVariants({
            variant,
            size,
            className,
          }),
        )}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        )}

        {/* Keep a stable element beside the spinner. Browser translation can
            replace bare text nodes, making React's insertBefore target invalid. */}
        <span className="contents">
          {loading && loadingText !== undefined ? loadingText : children}
        </span>
      </Comp>
    );
  },
);

Button.displayName = "Button";

export { Button, buttonVariants };
