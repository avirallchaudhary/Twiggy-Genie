"use client";

import { motion, type HTMLMotionProps } from "motion/react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost";

interface ButtonProps extends HTMLMotionProps<"button"> {
  variant?: ButtonVariant;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-orange-600 text-white hover:bg-orange-700 shadow-xs disabled:opacity-50",
  secondary:
    "bg-stone-900 text-white hover:bg-stone-800 shadow-xs disabled:opacity-50",
  outline:
    "border border-stone-300 bg-white text-stone-800 hover:border-orange-500 hover:bg-orange-50/50 disabled:opacity-50",
  ghost:
    "bg-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <motion.button
      whileTap={props.disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}
