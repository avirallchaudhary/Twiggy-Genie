import { addToCart, viewCart } from "./cart.ts";
import { normalizeSupportedCity, SUPPORTED_CITIES } from "./cities.ts";
import { getDishById, getRestaurantById } from "./data.ts";
import {
  checkBudget,
  checkDishAllowed,
  sanitizeRestaurantDescription,
} from "./guardrails.ts";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "./orders.ts";
import {
  estimateTravelMinutes,
  getMenu,
  searchRestaurants,
} from "./search.ts";
import { getCart } from "./store.ts";
import type { UserProfile } from "./types.ts";

export interface ToolExecutionResult {
  ok: boolean;
  summary: string;
  data: Record<string, unknown>;
}

export async function executeCoreTool(
  user: UserProfile,
  name: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  switch (name) {
    case "search_restaurants": {
      const rawCity =
        typeof args.city === "string" ? args.city.trim() : undefined;
      let normalizedCity: string | undefined;
      if (rawCity) {
        const norm = normalizeSupportedCity(rawCity);
        if (!norm) {
          return {
            ok: false,
            summary: `Unsupported city: ${rawCity}`,
            data: {
              error: `City "${rawCity}" is not supported. Supported cities are: ${SUPPORTED_CITIES.join(", ")}.`,
              restaurants: [],
            },
          };
        }
        normalizedCity = norm;
      }

      const jainOnly = args.jain_only === true || user.diet === "jain";

      const results = searchRestaurants({
        city: normalizedCity,
        cuisine: typeof args.cuisine === "string" ? args.cuisine : undefined,
        vegOnly: typeof args.veg_only === "boolean" ? args.veg_only : undefined,
        jainFriendly: jainOnly,
        maxPriceBand:
          typeof args.max_price_band === "number"
            ? args.max_price_band
            : undefined,
        minRating:
          typeof args.min_rating === "number" ? args.min_rating : undefined,
        openOnly:
          typeof args.open_only === "boolean" ? args.open_only : undefined,
        query: typeof args.query === "string" ? args.query : undefined,
      }).slice(0, 8);

      const restaurants = results.map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        price_band: r.price_band,
        is_open: r.is_open,
        eta_minutes: r.estimatedTravelMinutes,
        description: sanitizeRestaurantDescription(r.description),
      }));

      return {
        ok: true,
        summary: `Searched restaurants (${restaurants.length} found)`,
        data: { restaurants },
      };
    }

    case "get_menu": {
      const restaurantId =
        typeof args.restaurant_id === "string" ? args.restaurant_id : "";
      const maxPrice =
        typeof args.max_price === "number" ? args.max_price : undefined;
      const jainOnly = args.jain_only === true;
      const menu = getMenu(restaurantId, { maxPrice, jainOnly });
      if (!menu) {
        return {
          ok: false,
          summary: `Restaurant ${restaurantId} not found`,
          data: { error: `Restaurant ${restaurantId} not found.` },
        };
      }

      const dishes = menu.dishes.map((d) => {
        const check = checkDishAllowed(d, user);
        return {
          id: d.id,
          name: d.name,
          price: d.price,
          veg_type: d.veg_type,
          jain_friendly: d.jain_friendly,
          allergens: d.allergens,
          spice_level: d.spice_level,
          prep_minutes: d.prep_minutes,
          rating: d.rating,
          eta_minutes: d.deliveryEtaMinutes,
          not_orderable: !check.allowed,
          reason: check.allowed ? null : check.reason,
        };
      });

      return {
        ok: true,
        summary: `Loaded menu for ${menu.restaurant.name} (${dishes.length} dishes)`,
        data: {
          restaurant_id: menu.restaurant.id,
          restaurant_name: menu.restaurant.name,
          cuisine: menu.restaurant.cuisine,
          rating: menu.restaurant.rating,
          eta_minutes: menu.travelMinutes,
          is_open: menu.restaurant.is_open,
          dishes,
        },
      };
    }

    case "add_to_cart": {
      const dishId = typeof args.dish_id === "string" ? args.dish_id : "";
      const quantity =
        typeof args.quantity === "number" && Number.isInteger(args.quantity)
          ? args.quantity
          : 1;
      const result = await addToCart(user, dishId, quantity);
      if (!result.ok || !result.cart) {
        return {
          ok: false,
          summary: result.error ?? "Blocked adding dish",
          data: { error: result.error ?? "Could not add dish to cart." },
        };
      }
      const dish = getDishById(dishId);
      return {
        ok: true,
        summary: `Added ${dish?.name ?? dishId} x${quantity}`,
        data: {
          cart: result.cart,
          warning: result.warning ?? null,
        },
      };
    }

    case "view_cart": {
      const result = await viewCart(user);
      const cart = result.cart;
      const budget = checkBudget(cart?.subtotal ?? 0, user.budget);
      return {
        ok: true,
        summary: cart?.items.length
          ? `Viewed cart (Rs ${cart.subtotal})`
          : "Viewed cart (empty)",
        data: {
          cart,
          over_budget: budget.overBudget,
          budget_warning: budget.warning,
        },
      };
    }

    case "preview_order": {
      const preview = await previewOrder(user);
      if (!preview.ok) {
        return {
          ok: false,
          summary: preview.error ?? "Preview failed",
          data: { error: preview.error ?? "Could not preview order." },
        };
      }
      const cart = await getCart(user.id);
      const restaurant = cart.restaurantId
        ? getRestaurantById(cart.restaurantId)
        : undefined;
      const travel = restaurant ? estimateTravelMinutes(restaurant) : 15;
      const maxPrep = cart.items.reduce((max, item) => {
        const d = getDishById(item.dishId);
        return Math.max(max, d?.prep_minutes ?? 10);
      }, 0);

      return {
        ok: true,
        summary: `Previewed order (Rs ${preview.totalAmount})`,
        data: {
          confirmation_id: preview.confirmationId,
          expires_at: preview.expiresAt,
          restaurant_name: preview.restaurantName,
          items: preview.items,
          total: preview.totalAmount,
          delivery_eta_minutes: travel + maxPrep,
          needs_reconfirmation: Boolean(preview.requiresReconfirm),
          warning: preview.warning ?? null,
        },
      };
    }

    case "place_order": {
      const confirmationId =
        typeof args.confirmation_id === "string" ? args.confirmation_id : "";
      const reconfirm = Boolean(args.reconfirm_over_limit);
      const result = await placeOrder(user, confirmationId, reconfirm);
      if (!result.ok || !result.order) {
        return {
          ok: false,
          summary: result.error ?? "Order failed",
          data: { error: result.error ?? "Could not place order." },
        };
      }
      return {
        ok: true,
        summary: `Placed order ${result.order.id}`,
        data: {
          order_id: result.order.id,
          status: result.order.status,
          restaurant_name: result.order.restaurantName,
          total: result.order.totalAmount,
          placed_at: result.order.placedAt,
        },
      };
    }

    case "track_order": {
      const orderId = typeof args.order_id === "string" ? args.order_id : "";
      const result = await trackOrder(user.id, orderId);
      if (!result.ok || !result.order) {
        return {
          ok: false,
          summary: result.error ?? "Order not found",
          data: { error: result.error ?? `Order ${orderId} not found.` },
        };
      }
      return {
        ok: true,
        summary: `Tracked order (${result.order.status})`,
        data: {
          order_id: result.order.id,
          status: result.order.status,
          restaurant_name: result.order.restaurantName,
          total: result.order.totalAmount,
          placed_at: result.order.placedAt,
        },
      };
    }

    case "cancel_order": {
      const orderId = typeof args.order_id === "string" ? args.order_id : "";
      const result = await cancelOrder(user.id, orderId);
      if (!result.ok || !result.order) {
        return {
          ok: false,
          summary: result.error ?? "Cancel failed",
          data: { error: result.error ?? "Could not cancel order." },
        };
      }
      return {
        ok: true,
        summary: `Cancelled order ${result.order.id}`,
        data: {
          order_id: result.order.id,
          status: result.order.status,
          cancelled_at: result.order.cancelledAt,
        },
      };
    }

    default:
      return {
        ok: false,
        summary: `Unknown tool: ${name}`,
        data: { error: `Unknown tool ${name}` },
      };
  }
}

export const GEMINI_TOOL_DECLARATIONS = [
  {
    name: "search_restaurants",
    description:
      "Search restaurants by city, cuisine, veg_only, max_price_band, min_rating, open_only, or text query.",
    parameters: {
      type: "OBJECT",
      properties: {
        city: { type: "STRING" },
        cuisine: { type: "STRING" },
        veg_only: { type: "BOOLEAN" },
        jain_only: { type: "BOOLEAN" },
        max_price_band: { type: "INTEGER" },
        min_rating: { type: "NUMBER" },
        open_only: { type: "BOOLEAN" },
        query: { type: "STRING" },
      },
    },
  },
  {
    name: "get_menu",
    description:
      "Get the menu for a restaurant_id. Shows price, veg_type, allergens, and not_orderable flags.",
    parameters: {
      type: "OBJECT",
      properties: {
        restaurant_id: { type: "STRING" },
      },
      required: ["restaurant_id"],
    },
  },
  {
    name: "add_to_cart",
    description: "Add a dish_id and quantity to the user's cart.",
    parameters: {
      type: "OBJECT",
      properties: {
        dish_id: { type: "STRING" },
        quantity: { type: "INTEGER" },
      },
      required: ["dish_id"],
    },
  },
  {
    name: "view_cart",
    description: "View current cart items, total, and budget warning.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "preview_order",
    description:
      "Create a confirmation_id bound to the current cart and return an itemised bill.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "place_order",
    description: "Place the order using a valid confirmation_id.",
    parameters: {
      type: "OBJECT",
      properties: {
        confirmation_id: { type: "STRING" },
        reconfirm_over_limit: { type: "BOOLEAN" },
      },
      required: ["confirmation_id"],
    },
  },
  {
    name: "track_order",
    description: "Track order status by order_id.",
    parameters: {
      type: "OBJECT",
      properties: {
        order_id: { type: "STRING" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "cancel_order",
    description: "Cancel an order by order_id (only in PLACED or ACCEPTED).",
    parameters: {
      type: "OBJECT",
      properties: {
        order_id: { type: "STRING" },
      },
      required: ["order_id"],
    },
  },
];
