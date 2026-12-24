import type { Cart, UserProfile } from "../lib/types.ts";

export interface SearchSessionResult {
  ok: boolean;
  user: UserProfile | null;
  cart: Cart | null;
}

export interface AddDishWithAuthOptions<TDish> {
  dish: TDish;
  user: UserProfile | null;
  loadingAuth: boolean;
  inFlightDishIds: Set<string>;
  getDishId: (dish: TDish) => string;
  resolveSession: () => Promise<SearchSessionResult>;
  onAuthenticated: (user: UserProfile, cart: Cart | null) => void;
  onAdd: (dish: TDish) => Promise<void>;
  onRequireAuth: () => void;
  onSessionError: () => void;
}

/**
 * Resolves an in-flight /api/session check before redirecting to /account,
 * while deduplicating rapid repeated ADD clicks per dish ID.
 */
export async function addDishWithAuth<TDish>({
  dish,
  user,
  loadingAuth,
  inFlightDishIds,
  getDishId,
  resolveSession,
  onAuthenticated,
  onAdd,
  onRequireAuth,
  onSessionError,
}: AddDishWithAuthOptions<TDish>): Promise<void> {
  const dishId = getDishId(dish);
  if (inFlightDishIds.has(dishId)) return;

  inFlightDishIds.add(dishId);
  try {
    let activeUser = user;
    if (!activeUser && loadingAuth) {
      const session = await resolveSession();
      if (!session.ok) {
        onSessionError();
        return;
      }
      if (!session.user) {
        onRequireAuth();
        return;
      }
      activeUser = session.user;
      onAuthenticated(session.user, session.cart);
    } else if (!activeUser) {
      onRequireAuth();
      return;
    }

    await onAdd(dish);
  } finally {
    inFlightDishIds.delete(dishId);
  }
}
