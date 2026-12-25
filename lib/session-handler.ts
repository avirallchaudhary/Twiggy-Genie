import { getAuthenticatedUser } from "./auth.ts";
import { isDemoAuthEnabled } from "./demo-auth.ts";
import { getCart } from "./store.ts";
import type { Cart, UserProfile } from "./types.ts";

export interface SessionPayload {
  user: UserProfile | null;
  cart: Cart | null;
  demoEnabled: boolean;
}

export async function buildSessionPayload(
  request: Request
): Promise<SessionPayload> {
  const demoEnabled = isDemoAuthEnabled();
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return { user: null, cart: null, demoEnabled };
  }
  const cart = await getCart(user.id);
  return { user, cart, demoEnabled };
}
