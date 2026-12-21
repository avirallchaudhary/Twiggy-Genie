import type { Metadata } from "next";
import { GenieWorkspace } from "@/components/GenieWorkspace";

export const metadata: Metadata = {
  title: "Genie AI — Twiggy Genie",
  description:
    "Order food by talking to Genie AI in English or Hinglish with live cart and guardrails.",
};

export default function GeniePage() {
  return <GenieWorkspace />;
}
