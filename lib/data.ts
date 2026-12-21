import fs from "node:fs";
import path from "node:path";
import type { Dish, Restaurant } from "./types.ts";

let cachedRestaurants: Restaurant[] | null = null;
let cachedDishes: Dish[] | null = null;

function readJsonFile<T>(filename: string): T {
  const filePath = path.join(process.cwd(), "data", filename);
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

export function getAllRestaurants(): Restaurant[] {
  if (!cachedRestaurants) {
    cachedRestaurants = readJsonFile<Restaurant[]>("restaurants.json");
  }
  return cachedRestaurants;
}

export function getRestaurantById(id: string): Restaurant | undefined {
  return getAllRestaurants().find((r) => r.id === id);
}

export function getAllDishes(): Dish[] {
  if (!cachedDishes) {
    cachedDishes = readJsonFile<Dish[]>("dishes.json");
  }
  return cachedDishes;
}

export function getDishesByRestaurant(restaurantId: string): Dish[] {
  return getAllDishes().filter((d) => d.restaurant_id === restaurantId);
}

export function getDishById(id: string): Dish | undefined {
  return getAllDishes().find((d) => d.id === id);
}
