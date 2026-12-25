import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { addToCart, viewCart } from "./cart.ts";
import { getDishById, getRestaurantById } from "./data.ts";
import {
  checkBudget,
  checkDishAllowed,
  sanitizeRestaurantDescription,
} from "./guardrails.ts";
import { cancelOrder, previewOrder, placeOrder, trackOrder } from "./orders.ts";
import {
  estimateTravelMinutes,
  getMenu,
  searchRestaurants,
} from "./search.ts";
import { getCart } from "./store.ts";
import type { UserProfile } from "./types.ts";

function toolOk<T extends Record<string, unknown>>(summary: string, data: T) {
  return {
    content: [
      {
        type: "text" as const,
        text: `${summary}\n\n${JSON.stringify(data)}`,
      },
    ],
    structuredContent: data,
  };
}

function toolErr(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

export function createTwiggyMcpServer(user: UserProfile): McpServer {
  const server = new McpServer({
    name: "twiggy-genie",
    version: "1.0.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      description:
        "Search restaurants by city, cuisine, veg availability, price band, rating, open status, or text query.",
      inputSchema: {
        city: z.string().optional(),
        cuisine: z.string().optional(),
        veg_only: z.boolean().optional(),
        jain_only: z.boolean().optional(),
        max_price_band: z.number().int().min(1).max(4).optional(),
        min_rating: z.number().min(0).max(5).optional(),
        open_only: z.boolean().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => {
      const results = searchRestaurants({
        city: args.city,
        cuisine: args.cuisine,
        vegOnly: args.veg_only,
        jainFriendly: args.jain_only === true || user.diet === "jain",
        maxPriceBand: args.max_price_band,
        minRating: args.min_rating,
        openOnly: args.open_only,
        query: args.query,
      });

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

      return toolOk(`Found ${restaurants.length} restaurant(s).`, {
        restaurants,
      });
    }
  );

  server.registerTool(
    "get_menu",
    {
      description:
        "Get the menu for a restaurant by restaurant_id. Marks dishes that break the user's diet or allergen rules as not_orderable with a reason.",
      inputSchema: {
        restaurant_id: z.string().min(1),
      },
    },
    async ({ restaurant_id }) => {
      const menu = getMenu(restaurant_id);
      if (!menu) {
        return toolErr(`Restaurant ${restaurant_id} not found.`);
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
          not_orderable: !check.allowed,
          reason: check.allowed ? null : check.reason,
        };
      });

      return toolOk(
        `Menu for ${menu.restaurant.name} (${dishes.length} dishes).`,
        {
          restaurant_id: menu.restaurant.id,
          restaurant_name: menu.restaurant.name,
          is_open: menu.restaurant.is_open,
          dishes,
        }
      );
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a dish to the user's cart. Enforces allergen, diet, closed-restaurant, and single-restaurant cart rules.",
      inputSchema: {
        dish_id: z.string().min(1),
        quantity: z.number().int().min(1).default(1),
      },
    },
    async ({ dish_id, quantity }) => {
      const result = await addToCart(user, dish_id, quantity);
      if (!result.ok || !result.cart) {
        return toolErr(result.error ?? "Could not add dish to cart.");
      }

      const summary = result.warning
        ? `Added to cart. ${result.warning}`
        : `Added to cart. Subtotal is Rs ${result.cart.subtotal}.`;

      return toolOk(summary, {
        restaurant_id: result.cart.restaurantId,
        restaurant_name: result.cart.restaurantName,
        items: result.cart.items,
        total: result.cart.subtotal,
        budget_warning: result.warning ?? null,
      });
    }
  );

  server.registerTool(
    "view_cart",
    {
      description:
        "View the user's current cart with itemised prices, total, and any budget warning.",
      inputSchema: {},
    },
    async () => {
      const result = await viewCart(user);
      const cart = result.cart;
      if (!cart || cart.items.length === 0) {
        return toolOk("Your cart is empty.", {
          restaurant_id: null,
          restaurant_name: null,
          items: [],
          total: 0,
          budget: user.budget,
          over_budget: false,
          budget_warning: null,
        });
      }

      const budget = checkBudget(cart.subtotal, user.budget);
      const summary = budget.warning
        ? `Cart total is Rs ${cart.subtotal}. ${budget.warning}`
        : `Cart total is Rs ${cart.subtotal} across ${cart.items.length} item(s).`;

      return toolOk(summary, {
        restaurant_id: cart.restaurantId,
        restaurant_name: cart.restaurantName,
        items: cart.items,
        total: cart.subtotal,
        budget: user.budget,
        over_budget: budget.overBudget,
        budget_warning: budget.warning,
      });
    }
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Preview the current cart as an itemised bill and create a 10-minute confirmation_id bound to the cart.",
      inputSchema: {},
    },
    async () => {
      const preview = await previewOrder(user);
      if (!preview.ok) {
        return toolErr(preview.error ?? "Could not preview order.");
      }

      const cart = await getCart(user.id);
      const restaurant = cart.restaurantId
        ? getRestaurantById(cart.restaurantId)
        : undefined;
      const travelMinutes = restaurant ? estimateTravelMinutes(restaurant) : 15;
      const maxPrep = cart.items.reduce((max, item) => {
        const dish = getDishById(item.dishId);
        return Math.max(max, dish?.prep_minutes ?? 10);
      }, 0);
      const deliveryEtaMinutes = travelMinutes + maxPrep;

      const summary = preview.requiresReconfirm
        ? `Order preview ready (Rs ${preview.totalAmount}). Explicit re-confirmation is required above Rs 2000.`
        : `Order preview ready for ${preview.restaurantName}: Rs ${preview.totalAmount}, ETA ${deliveryEtaMinutes} min.`;

      return toolOk(summary, {
        confirmation_id: preview.confirmationId,
        expires_at: preview.expiresAt,
        restaurant_name: preview.restaurantName,
        items: preview.items,
        total: preview.totalAmount,
        delivery_eta_minutes: deliveryEtaMinutes,
        needs_reconfirmation: Boolean(preview.requiresReconfirm),
        warning: preview.warning ?? null,
      });
    }
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place an order using a valid, unexpired confirmation_id from preview_order.",
      inputSchema: {
        confirmation_id: z.string().min(1),
        reconfirm_over_limit: z.boolean().optional(),
      },
    },
    async ({ confirmation_id, reconfirm_over_limit }) => {
      const result = await placeOrder(
        user,
        confirmation_id,
        Boolean(reconfirm_over_limit)
      );
      if (!result.ok || !result.order) {
        return toolErr(result.error ?? "Could not place order.");
      }

      return toolOk(
        `Order ${result.order.id} placed with status ${result.order.status}.`,
        {
          order_id: result.order.id,
          status: result.order.status,
          restaurant_name: result.order.restaurantName,
          total: result.order.totalAmount,
          placed_at: result.order.placedAt,
        }
      );
    }
  );

  server.registerTool(
    "track_order",
    {
      description:
        "Track an order by order_id and return its current simulated status and delivery ETA.",
      inputSchema: {
        order_id: z.string().min(1),
      },
    },
    async ({ order_id }) => {
      const result = await trackOrder(user.id, order_id);
      if (!result.ok || !result.order) {
        return toolErr(result.error ?? `Order ${order_id} not found.`);
      }

      const order = result.order;
      const restaurant = getRestaurantById(order.restaurantId);
      const travelMinutes = restaurant ? estimateTravelMinutes(restaurant) : 15;
      const maxPrep = order.items.reduce((max, item) => {
        const dish = getDishById(item.dishId);
        return Math.max(max, dish?.prep_minutes ?? 10);
      }, 0);
      const totalEta = travelMinutes + maxPrep;
      const elapsedMinutes = Math.floor(
        (Date.now() - Date.parse(order.placedAt)) / 60000
      );
      const remainingEta =
        order.status === "DELIVERED" || order.status === "CANCELLED"
          ? 0
          : Math.max(1, totalEta - elapsedMinutes);

      return toolOk(
        `Order ${order.id} is ${order.status} (ETA ${remainingEta} min).`,
        {
          order_id: order.id,
          status: order.status,
          restaurant_name: order.restaurantName,
          total: order.totalAmount,
          eta_minutes: remainingEta,
          placed_at: order.placedAt,
        }
      );
    }
  );

  server.registerTool(
    "cancel_order",
    {
      description:
        "Cancel an order by order_id. Only allowed while status is PLACED or ACCEPTED.",
      inputSchema: {
        order_id: z.string().min(1),
      },
    },
    async ({ order_id }) => {
      const result = await cancelOrder(user.id, order_id);
      if (!result.ok || !result.order) {
        return toolErr(result.error ?? "Could not cancel order.");
      }

      return toolOk(`Order ${result.order.id} has been cancelled.`, {
        order_id: result.order.id,
        status: result.order.status,
        cancelled_at: result.order.cancelledAt,
      });
    }
  );

  return server;
}
