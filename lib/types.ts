export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type VegType = "veg" | "egg" | "nonveg";

export type UserRole = "customer" | "admin";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: DietType;
  allergens: string[];
  budget: number;
  role?: UserRole;
  emailVerified?: boolean;
  createdAt: string;
}

export interface UserRecord extends UserProfile {
  passwordHash: string;
  verificationToken?: string | null;
  verificationExpiresAt?: string | null;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface CartItem {
  dishId: string;
  dishName: string;
  price: number;
  quantity: number;
}

export interface Cart {
  userId: string;
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartItem[];
  subtotal: number;
  updatedAt: string;
}

export interface Confirmation {
  id: string;
  userId: string;
  restaurantId: string;
  cartHash: string;
  totalAmount: number;
  requiresReconfirm: boolean;
  expiresAt: string;
  createdAt: string;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItem {
  dishId: string;
  dishName: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  placedAt: string;
  cancelledAt: string | null;
}

export type GuardrailResult =
  | { allowed: true }
  | { allowed: false; reason: string };
